<?php

namespace App\Policies;

use App\Models\TaskFile;
use App\Models\User;

class TaskFilePolicy
{
    /** Pengunggahnya atau manajer proyek, selama tugasnya masih boleh mereka kerjakan. */
    public function delete(User $user, TaskFile $file): bool
    {
        return $user->can('updateStatus', $file->task)
            && in_array($user->id, [$file->user_id, $file->task->project->manager_id], true);
    }
}
