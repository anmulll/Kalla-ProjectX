<?php

namespace App\Support;

use App\Enums\ApprovalStatus;
use App\Enums\TaskStatus;
use App\Models\Notice;
use App\Models\Project;
use App\Models\TaskLog;

class History
{
    /** Menyusun riwayat dan notifikasi proyek yang belum punya riwayat, dari pengajuan, feedback, tugas, dan notulennya. */
    public static function rebuild(): void
    {
        $projects = Project::doesntHave('logs')
            ->with(['members', 'approvals' => ['requester', 'endorser', 'decider'], 'feedback' => ['author', 'handler'], 'events.minutesAuthor'])->get();

        foreach ($projects as $project) {
            foreach ($project->approvals as $a) {
                $a->setRelation('project', $project);
                $a->record('ajukan', $a->requester, $a->created_at);
                if ($a->endorser) {
                    $a->record('teruskan', $a->endorser, $a->endorsed_at);
                }
                if ($a->decider) {
                    $a->record($a->status === ApprovalStatus::Disetujui ? 'setujui' : 'tolak', $a->decider, $a->decided_at);
                } elseif ($a->status === ApprovalStatus::Ditarik) {
                    $a->record('tarik', $a->requester, $a->updated_at);
                }
            }
            foreach ($project->feedback as $f) {
                $f->setRelation('project', $project);
                $f->record('kirim', $f->author, $f->created_at);
                if ($f->handler) {
                    $f->record('jawab', $f->handler, $f->handled_at);
                }
            }
            foreach ($project->events->whereNotNull('minutes_at') as $event) {
                $event->setRelation('project', $project)->recordMinutes($event->minutesAuthor, $event->minutes_at);
            }
        }

        $steps = TaskLog::whereIn('status', [TaskStatus::Selesai, TaskStatus::Terhambat])->with(['task', 'user'])
            ->whereHas('task', fn ($q) => $q->whereIn('project_id', $projects->modelKeys()))->get();
        foreach ($steps as $step) {
            $step->task->setRelation('project', $projects->find($step->task->project_id))->recordStatus($step->user, $step->status, $step->body, $step->created_at);
        }

        // Yang sudah lama dianggap terbaca, supaya orang tidak langsung dihadapkan pada tumpukan kejadian lampau.
        Notice::whereIn('project_id', $projects->modelKeys())->where('created_at', '<', now()->subDays(5))->update(['read_at' => now()]);
    }
}
