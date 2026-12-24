<?php

namespace App\Models;

use App\Enums\ApprovalStatus;
use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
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
        return ['type' => ApprovalType::class, 'status' => ApprovalStatus::class, 'decided_at' => 'datetime'];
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

    /** Menyimpan keputusan beserta akibatnya sekaligus. Hanya bisa dilakukan satu kali. */
    public function decide(User $by, bool $approve, ?string $note): void
    {
        DB::transaction(function () use ($by, $approve, $note) {
            // Baris dikunci supaya dua keputusan bersamaan tidak menggeser jadwal dua kali.
            $current = self::whereKey($this->id)->lockForUpdate()->firstOrFail();
            if ($current->status !== ApprovalStatus::Menunggu) {
                throw ValidationException::withMessages(['approval' => 'Pengajuan ini sudah diputuskan.']);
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
