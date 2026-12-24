<?php

namespace App\Models;

use App\Enums\ApprovalStatus;
use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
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
    public function awaitsUnitHead(): bool
    {
        return ! $this->endorsed_by
            && $this->type !== ApprovalType::Status
            && ! ($this->requester->role === Role::KepalaUnit && $this->requester->unit_id === $this->project->unit_id);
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

                return;
            }

            $this->update([
                'status' => $approve ? ApprovalStatus::Disetujui : ApprovalStatus::Ditolak,
                'decided_by' => $by->id,
                'decided_at' => now(),
                'note' => $note,
            ]);

            if ($this->type === ApprovalType::ProyekBaru) {
                $project->update(['status' => $approve ? ProjectStatus::Berjalan : ProjectStatus::Ditolak]);
            } elseif ($approve) {
                match ($this->type) {
                    ApprovalType::Anggaran => $project->update(['budget' => (int) $this->new_value]),
                    ApprovalType::Jadwal => self::postpone($project, Carbon::parse($this->new_value), $by),
                    ApprovalType::Status => self::moveTo($project, ProjectStatus::from($this->new_value)),
                };
            }
        });
    }

    public function withdraw(): void
    {
        DB::transaction(function () {
            $project = Project::whereKey($this->project_id)->lockForUpdate()->firstOrFail();
            $this->lockWaiting();
            $this->update(['status' => ApprovalStatus::Ditarik]);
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
