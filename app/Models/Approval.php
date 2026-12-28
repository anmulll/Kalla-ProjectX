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
        return ['type' => ApprovalType::class, 'status' => ApprovalStatus::class, 'decided_at' => 'datetime', 'endorsed_at' => 'datetime', 'new_end_date' => 'date'];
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

    /** Kepala Unit yang menyetujui sebelum diteruskan ke Direksi. */
    public function endorser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'endorsed_by');
    }

    /** Serah terima: pengajuan supaya proyek berstatus selesai. */
    public function isHandover(): bool
    {
        return $this->type === ApprovalType::Status && $this->new_value === ProjectStatus::Selesai->value;
    }

    /** Rencana hasil masa persiapan, diajukan supaya proyek mulai berjalan. */
    public function isPlan(): bool
    {
        return $this->type === ApprovalType::Status && $this->old_value === ProjectStatus::Persiapan->value && $this->new_value === ProjectStatus::Berjalan->value;
    }

    private function label(): string
    {
        return match (true) {
            $this->isHandover() => 'serah terima proyek',
            $this->isPlan() => 'rencana proyek',
            default => $this->type->label(),
        };
    }

    /** Diikuti jumlah harinya. */
    public function reminderTitle(): string
    {
        return ucfirst($this->label()).' sudah menunggu';
    }

    /** end: tenggat baru yang ikut diajukan saat melanjutkan proyek. */
    public static function submit(Project $project, User $by, ApprovalType $type, string $new, string $reason, ?string $end = null): self
    {
        return DB::transaction(function () use ($project, $by, $type, $new, $reason, $end) {
            if (Project::whereKey($project->id)->lockForUpdate()->first()->status !== $project->status) {
                throw ValidationException::withMessages(['type' => 'Status proyek baru saja berubah. Muat ulang halaman ini.']);
            }
            if ($project->approvals()->where('type', $type)->where('status', ApprovalStatus::Menunggu)->exists()) {
                throw ValidationException::withMessages(['type' => 'Masih ada pengajuan sejenis yang menunggu keputusan.']);
            }
            $approval = $project->approvals()->create([
                'requested_by' => $by->id,
                'type' => $type,
                'old_value' => match ($type) {
                    ApprovalType::Jadwal => $project->end_date->toDateString(),
                    ApprovalType::Status => $project->status->value,
                    default => $project->budget,
                },
                'new_value' => $new,
                'new_end_date' => $end,
                'reason' => $reason,
                'status' => ApprovalStatus::Menunggu,
            ]);
            $approval->record('ajukan', $by);

            return $approval;
        });
    }

    /** Pengajuan dari Kepala Unit sendiri, perubahan status selain rencana dan serah terima, serta unit yang belum punya Kepala Unit langsung ke Direksi. */
    private function needsUnitHead(): bool
    {
        return ($this->type !== ApprovalType::Status || $this->isHandover() || $this->isPlan())
            && ! ($this->requester->role === Role::KepalaUnit && $this->requester->unit_id === $this->project->unit_id)
            && $this->project->unit->heads->isNotEmpty();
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
            ApprovalType::Jadwal => Carbon::parse($this->new_value)->gt($this->project->scheduleLimit()),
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
            default => $show($this->old_value).' menjadi '.$show($this->new_value).($this->new_end_date ? ", tenggat baru {$this->new_end_date->translatedFormat('j M Y')}" : ''),
        };
    }

    /** Mencatat satu langkah pengajuan di riwayat proyek dan memberi tahu orang berikutnya. */
    public function record(string $step, User $by, ?\DateTimeInterface $at = null): void
    {
        $project = $this->project;
        $name = $this->label();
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
        Notice::where('project_id', $project->id)->whereNull('read_at')
            ->where(fn ($q) => $q->where('title', $waiting)->orWhere('title', 'like', $this->reminderTitle().'%'))->update(['read_at' => $at ?? now()]);

        $send = fn (iterable $to, string $title, string $url) => Notice::send($to, $by, 'pengajuan', $title, $detail, $url, $project, $at);
        $heads = $project->unit->heads;
        if ($step === 'ajukan' && $this->needsUnitHead()) {
            $send($heads, $waiting, '/persetujuan');
        } elseif ($step === 'ajukan' || $step === 'teruskan') {
            $send(User::where('role', Role::Direksi)->pluck('id'), $waiting, '/persetujuan');
            if ($step === 'ajukan') {
                // Tidak ikut memutuskan, tetapi perlu tahu apa yang terjadi di unitnya.
                $send($heads, ucfirst($name)." diajukan: $project->name", "/proyek/$project->id");
            }
        }
        if ($step === 'teruskan') {
            $send([$this->requested_by], ucfirst($name).' disetujui Kepala Unit, menunggu Direksi', '/persetujuan');
        }
        if ($step === 'setujui' || $step === 'tolak') {
            // Tenggat dan status baru juga menyangkut seluruh tim. Saat proyek dimulai, tim mendapat kabar tugasnya sendiri.
            $team = $step === 'setujui' && ! $this->isPlan() && in_array($this->type, [ApprovalType::Jadwal, ApprovalType::Status], true) ? $project->members->modelKeys() : [];
            $send([$this->requested_by, $project->manager_id, ...$heads->modelKeys(), ...$team], ucfirst($name).($step === 'setujui' ? ' disetujui' : ' ditolak'), "/proyek/$project->id");
        }
    }

    /** Jumlah pengajuan yang menunggu keputusan pengguna ini. */
    public static function countFor(User $user): int
    {
        if (! in_array($user->role, [Role::Direksi, Role::KepalaUnit], true)) {
            return 0;
        }

        return self::where('status', ApprovalStatus::Menunggu)
            ->whereIn('project_id', Project::visibleTo($user)->select('id'))->with(['requester', 'project.unit.heads'])->get()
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

            if ($approve && in_array($this->type, [ApprovalType::Jadwal, ApprovalType::Anggaran], true) && ! in_array($project->status, [ProjectStatus::Persiapan, ProjectStatus::Berjalan], true)) {
                throw ValidationException::withMessages(['approval' => 'Proyek sedang tidak berjalan. Pengajuan ini bisa disetujui setelah proyeknya dilanjutkan.']);
            }
            if ($approve && $this->type === ApprovalType::Anggaran && (int) $this->new_value < $project->spent) {
                throw ValidationException::withMessages(['approval' => 'Realisasi proyek sudah melebihi anggaran yang diajukan. Tolak pengajuan ini supaya manajer mengajukan angka baru.']);
            }
            if ($approve && $this->type === ApprovalType::Anggaran && (int) $this->new_value < $project->budgetItems()->sum('amount')) {
                throw ValidationException::withMessages(['approval' => 'Rincian anggaran proyek sudah melebihi anggaran yang diajukan. Tolak pengajuan ini supaya manajer mengurangi rinciannya.']);
            }
            if ($approve && $this->type === ApprovalType::ProyekBaru && $project->end_date->lt(today())) {
                throw ValidationException::withMessages(['approval' => 'Tenggat proyek ini sudah lewat selama menunggu. Tolak pengajuan ini supaya tanggalnya diperbaiki.']);
            }
            if ($approve && $this->isPlan() && ($problem = $project->startingProblem())) {
                throw ValidationException::withMessages(['approval' => $problem]);
            }
            if ($approve && $this->isHandover() && ($problem = $project->status === ProjectStatus::Berjalan ? $project->closingProblem() : 'Proyek ini sedang tidak berjalan.')) {
                throw ValidationException::withMessages(['approval' => $problem]);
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
                $project->update(['status' => $approve ? ProjectStatus::Persiapan : ProjectStatus::Ditolak]);
                if ($approve && ! $project->tasks()->exists()) {
                    $project->template?->applyTo($project, $this->requester);
                }
            } elseif ($approve) {
                match ($this->type) {
                    ApprovalType::Anggaran => $project->update(['budget' => (int) $this->new_value]),
                    ApprovalType::Jadwal => self::postpone($project, Carbon::parse($this->new_value), $by),
                    ApprovalType::Status => $this->applyStatus($project, $by),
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

    private function applyStatus(Project $project, User $by): void
    {
        $status = ProjectStatus::from($this->new_value);
        $project->update(['status' => $status]);
        if ($this->new_end_date?->gt($project->end_date)) {
            self::postpone($project, $this->new_end_date, $by);
        }
        if ($this->isPlan()) {
            foreach ($project->tasks()->get()->groupBy('assignee_id') as $id => $tasks) {
                if ($id !== $project->manager_id) {
                    Notice::send([$id], $by, 'tugas', "Proyek dimulai: $project->name", "{$tasks->count()} tugas untuk Anda, yang pertama mulai {$tasks->min('start_date')->translatedFormat('j M Y')}", '/tugas', $project);
                }
            }
        }
        if ($status === ProjectStatus::Selesai) {
            Notice::send(User::where('role', Role::Direksi)->pluck('id'), $by, 'status', "Proyek selesai: $project->name", "Serah terima disetujui $by->name", "/proyek/$project->id", $project);
        }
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
            ->update(['due_date' => DB::raw("DATE_ADD(due_date, INTERVAL $days DAY)"), 'planned_due_date' => DB::raw("DATE_ADD(planned_due_date, INTERVAL $days DAY)")]);

        foreach ($project->tasks()->where('status', '!=', TaskStatus::Selesai)->get() as $task) {
            $task->log($by, 'ubah', "Tenggat mundur $days hari menjadi {$task->due_date->translatedFormat('j M Y')}, mengikuti jadwal proyek yang disetujui");
        }
    }
}
