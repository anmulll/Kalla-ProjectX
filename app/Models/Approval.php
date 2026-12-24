<?php

namespace App\Models;

use App\Enums\ApprovalStatus;
use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use Illuminate\Database\Eloquent\Builder;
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

    /** Peran yang mendapat giliran memutuskan. Pasangannya untuk kueri: scopeAwaiting. */
    public function decidingRole(): Role
    {
        return $this->type === ApprovalType::ProyekBaru || $this->endorsed_by ? Role::Direksi : Role::KepalaUnit;
    }

    /** Pengajuan yang menunggu keputusan pengguna ini. */
    public function scopeAwaiting(Builder $query, User $user): void
    {
        $query->where('status', ApprovalStatus::Menunggu);
        match ($user->role) {
            Role::Direksi => $query->where(fn (Builder $q) => $q->where('type', ApprovalType::ProyekBaru)->orWhereNotNull('endorsed_by')),
            Role::KepalaUnit => $query->where('type', '!=', ApprovalType::ProyekBaru)->whereNull('endorsed_by')
                ->whereHas('project', fn (Builder $q) => $q->where('unit_id', $user->unit_id)),
            default => $query->whereRaw('false'),
        };
    }

    /** Menyimpan keputusan beserta akibatnya sekaligus. Tiap tahap hanya bisa diputuskan satu kali. */
    public function decide(User $by, bool $approve, ?string $note): void
    {
        DB::transaction(function () use ($by, $approve, $note) {
            // Baris dikunci supaya dua keputusan bersamaan tidak menggeser jadwal dua kali.
            $current = self::whereKey($this->id)->lockForUpdate()->firstOrFail();
            // Tahapnya juga dibandingkan, supaya dua Kepala Unit tidak bersama-sama melewati Direksi.
            if ($current->status !== ApprovalStatus::Menunggu || $current->endorsed_by !== $this->endorsed_by) {
                throw ValidationException::withMessages(['approval' => 'Pengajuan ini sudah diputuskan.']);
            }

            if ($approve && $this->type === ApprovalType::Anggaran && ! $this->endorsed_by) {
                $this->update(['endorsed_by' => $by->id, 'endorsed_at' => now()]);

                return;
            }

            $this->update([
                'status' => $approve ? ApprovalStatus::Disetujui : ApprovalStatus::Ditolak,
                'decided_by' => $by->id,
                'decided_at' => now(),
                'note' => $note,
            ]);

            $project = Project::whereKey($this->project_id)->lockForUpdate()->firstOrFail();

            if ($this->type === ApprovalType::ProyekBaru) {
                $project->update(['status' => $approve ? ProjectStatus::Berjalan : ProjectStatus::Ditolak]);
            } elseif ($approve && $this->type === ApprovalType::Anggaran) {
                $project->update(['budget' => (int) $this->new_value]);
            } elseif ($approve) {
                self::postpone($project, Carbon::parse($this->new_value), $by);
            }
        });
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
