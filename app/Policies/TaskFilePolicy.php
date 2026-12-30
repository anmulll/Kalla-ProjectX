<?php

namespace App\Policies;

use App\Enums\TaskStatus;
use App\Models\TaskFile;
use App\Models\User;

class TaskFilePolicy
{
    /** Pengunggahnya atau manajer proyek, selama tugasnya belum selesai: bukti tugas yang selesai dan diterima tidak boleh hilang. */
    public function delete(User $user, TaskFile $file): bool
    {
        return $file->task->status !== TaskStatus::Selesai
            && $user->can('updateStatus', $file->task)
            && in_array($user->id, [$file->user_id, $file->task->project->manager_id], true);
    }
}
