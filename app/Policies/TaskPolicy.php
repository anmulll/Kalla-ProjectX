<?php

namespace App\Policies;

use App\Enums\ProjectStatus;
use App\Models\Task;
use App\Models\User;

class TaskPolicy
{
    public function updateStatus(User $user, Task $task): bool
    {
        return $task->project->status === ProjectStatus::Berjalan
            && in_array($user->id, [$task->assignee_id, $task->project->manager_id], true);
    }
}
