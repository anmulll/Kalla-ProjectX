<?php

namespace App\Models;

use App\Enums\ApprovalStatus;
use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Support\Present;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class Approval extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return ['type' => ApprovalType::class, 'status' => ApprovalStatus::class, 'decided_at' => 'datetime', 'endorsed_at' => 'datetime'];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function requester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by');
    }

    public function decider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by');
    }

    /** Kepala Unit yang menyetujui perubahan anggaran sebelum diteruskan ke Direksi. */
    public function endorser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'endorsed_by');
    }

    /** Pengajuan dari Kepala Unit sendiri dan perubahan status langsung ke Direksi. */
    private function needsUnitHead(): bool
    {
        return $this->type !== ApprovalType::Status
            && ! ($this->requester->role === Role::KepalaUnit && $this->requester->unit_id === $this->project->unit_id);
    }

    public function awaitsUnitHead(): bool
    {
        return ! $this->endorsed_by && $this->needsUnitHead();
    }

    public function decidingRole(): Role
    {
        return $this->awaitsUnitHead() ? Role::KepalaUnit : Role::Direksi;
    }

    /** Persetujuan Kepala Unit masih diteruskan ke Direksi. */
    public function forwards(): bool
    {
        return $this->awaitsUnitHead() && match ($this->type) {
            ApprovalType::ProyekBaru => true,
            ApprovalType::Anggaran => (int) $this->new_value > $this->project->budgetLimit(),
            default => false,
        };
    }

    /** Isi pengajuan dalam satu baris, misalnya "Rp 1.000 menjadi Rp 2.000". */
    public function change(): ?string
    {
        $show = fn (string $value) => match ($this->type) {
            ApprovalType::Jadwal => Carbon::parse($value)->translatedFormat('j M Y'),
            ApprovalType::Status => ucfirst($value),
            default => Present::rupiah((int) $value),
        };

        return match (true) {
            $this->type === ApprovalType::ProyekBaru => $this->new_value ? 'Anggaran '.$show($this->new_value) : null,
            $this->old_value === null => $show($this->new_value),
            default => $show($this->old_value).' menjadi '.$show($this->new_value),
        };
    }

    /** Mencatat satu langkah pengajuan di riwayat proyek dan memberi tahu orang berikutnya. */
    public function record(string $step, User $by, ?\DateTimeInterface $at = null): void
    {
        $project = $this->project;
        $name = $this->type->label();
        $text = match ($step) {
            'ajukan' => "mengajukan $name",
            'teruskan' => "menyetujui $name dan meneruskannya ke Direksi",
            'setujui' => "menyetujui $name",
            'tolak' => "menolak $name",
            'tarik' => "menarik pengajuan $name",
        };
        $reason = match ($step) {
            'ajukan' => "Alasan: $this->reason",
            'setujui', 'tolak' => $this->note ? "Catatan: $this->note" : null,
            default => null,
        };
        $detail = implode("\n", array_filter([$this->change(), $reason])) ?: null;
        $project->log($by, 'pengajuan', $text, $detail, $at);

        $waiting = ucfirst($name).' menunggu keputusan Anda';
        // Tahap sebelumnya sudah selesai, jadi pemberitahuannya tidak perlu dibaca lagi.
        Notice::where(['project_id' => $project->id, 'title' => $waiting])->whereNull('read_at')->update(['read_at' => $at ?? now()]);

        $send = fn (iterable $to, string $title, string $url) => Notice::send($to, $by, 'pengajuan', $title, $detail, $url, $project, $at);
        if ($step === 'ajukan' && $this->needsUnitHead()) {
            $send(User::where('role', Role::KepalaUnit)->where('unit_id', $project->unit_id)->pluck('id'), $waiting, '/persetujuan');
        } elseif ($step === 'ajukan' || $step === 'teruskan') {
            $send(User::where('role', Role::Direksi)->pluck('id'), $waiting, '/persetujuan');
        }
        if ($step === 'teruskan') {
            $send([$this->requested_by], ucfirst($name).' disetujui Kepala Unit, menunggu Direksi', '/persetujuan');
        }
        if ($step === 'setujui' || $step === 'tolak') {
            // Tenggat dan status baru juga menyangkut seluruh tim.
            $team = $step === 'setujui' && in_array($this->type, [ApprovalType::Jadwal, ApprovalType::Status], true) ? $project->members->modelKeys() : [];
            $send([$this->requested_by, $project->manager_id, ...$team], ucfirst($name).($step === 'setujui' ? ' disetujui' : ' ditolak'), "/proyek/$project->id");
        }
    }

    /** Jumlah pengajuan yang menunggu keputusan pengguna ini. */
    public static function countFor(User $user): int
    {
        if (! in_array($user->role, [Role::Direksi, Role::KepalaUnit], true)) {
            return 0;
        }

        return self::where('status', ApprovalStatus::Menunggu)
            ->whereIn('project_id', Project::visibleTo($user)->select('id'))->with(['requester', 'project'])->get()
            ->filter(fn (self $a) => $user->can('decide', $a))->count();
    }

    /** Mengunci pengajuan dan memastikan belum diputuskan orang lain sejak halaman dibuka. */
    private function lockWaiting(): void
    {
        $current = self::whereKey($this->id)->lockForUpdate()->firstOrFail();
        // Tahapnya juga dibandingkan, supaya dua Kepala Unit tidak bersama-sama melewati Direksi.
        if ($current->status !== ApprovalStatus::Menunggu || $current->endorsed_by !== $this->endorsed_by) {
            throw ValidationException::withMessages(['approval' => 'Pengajuan ini sudah diputuskan atau ditarik.']);
        }
    }

    /** Menyimpan keputusan beserta akibatnya sekaligus. Tiap tahap hanya bisa diputuskan satu kali. */
    public function decide(User $by, bool $approve, ?string $note): void
    {
        DB::transaction(function () use ($by, $approve, $note) {
            // Proyek dikunci lebih dulu, urutannya sama dengan saat pengajuan dibuat.
            $project = Project::whereKey($this->project_id)->lockForUpdate()->firstOrFail();
            $this->lockWaiting();
            $this->setRelation('project', $project);

            if ($approve && $this->type === ApprovalType::Anggaran && (int) $this->new_value < $project->spent) {
                throw ValidationException::withMessages(['approval' => 'Realisasi proyek sudah melebihi anggaran yang diajukan. Tolak pengajuan ini supaya manajer mengajukan angka baru.']);
            }
            if ($approve && $this->forwards()) {
                $this->update(['endorsed_by' => $by->id, 'endorsed_at' => now()]);
                $this->record('teruskan', $by);

                return;
            }

            $this->update([
                'status' => $approve ? ApprovalStatus::Disetujui : ApprovalStatus::Ditolak,
                'decided_by' => $by->id,
                'decided_at' => now(),
                'note' => $note,
            ]);
            $this->record($approve ? 'setujui' : 'tolak', $by);

            if ($this->type === ApprovalType::ProyekBaru) {
                $project->update(['status' => $approve ? ProjectStatus::Berjalan : ProjectStatus::Ditolak]);
                if ($approve && ! $project->tasks()->exists()) {
                    $project->template?->applyTo($project, $this->requester);
                }
            } elseif ($approve) {
                match ($this->type) {
                    ApprovalType::Anggaran => $project->update(['budget' => (int) $this->new_value]),
                    ApprovalType::Jadwal => self::postpone($project, Carbon::parse($this->new_value), $by),
                    ApprovalType::Status => self::moveTo($project, ProjectStatus::from($this->new_value)),
                };
            }
        });
    }

    public function withdraw(User $by): void
    {
        DB::transaction(function () use ($by) {
            $project = Project::whereKey($this->project_id)->lockForUpdate()->firstOrFail();
            $this->lockWaiting();
            $this->update(['status' => ApprovalStatus::Ditarik]);
            $this->record('tarik', $by);
            if ($this->type === ApprovalType::ProyekBaru) {
                $project->update(['status' => ProjectStatus::Ditarik]);
            }
        });
    }

    private static function moveTo(Project $project, ProjectStatus $status): void
    {
        $project->update(['status' => $status]);
        if ($status === ProjectStatus::Dibatalkan) {
            $project->approvals()->where('status', ApprovalStatus::Menunggu)
                ->update(['status' => ApprovalStatus::Ditarik, 'note' => 'Proyek dibatalkan.']);
            Notice::where('project_id', $project->id)->where('url', '/persetujuan')->whereNull('read_at')->update(['read_at' => now()]);
        }
    }

    private static function postpone(Project $project, Carbon $end, User $by): void
    {
        $days = (int) $project->end_date->diffInDays($end);
        $project->update(['end_date' => $end]);

        $project->tasks()->where('status', TaskStatus::Belum)
            ->update(['start_date' => DB::raw("DATE_ADD(start_date, INTERVAL $days DAY)")]);
        $project->tasks()->where('status', '!=', TaskStatus::Selesai)
            ->update(['due_date' => DB::raw("DATE_ADD(due_date, INTERVAL $days DAY)")]);

        foreach ($project->tasks()->where('status', '!=', TaskStatus::Selesai)->get() as $task) {
            $task->log($by, 'ubah', "Tenggat mundur $days hari menjadi {$task->due_date->translatedFormat('j M Y')}, mengikuti jadwal proyek yang disetujui");
        }
    }
}
