<?php

namespace App\Policies;

use App\Enums\ProjectStatus;
use App\Enums\TaskStatus;
use App\Models\Task;
use App\Models\User;

class TaskPolicy
{
    /** Penanggung jawab yang sudah dikeluarkan dari tim, atau perannya tidak lagi mengerjakan proyek, tidak lagi memegang tugasnya. */
    public function updateStatus(User $user, Task $task): bool
    {
        return $task->project->status === ProjectStatus::Berjalan
            && ($task->project->isManagedBy($user)
                || ($task->assignee_id === $user->id && $user->role->joinsTeams() && $task->project->members->contains($user)));
    }

    /** Checklist tugas yang sudah selesai menjadi catatan dan tidak diubah lagi. */
    public function editItems(User $user, Task $task): bool
    {
        return $task->status !== TaskStatus::Selesai && ($user->can('manage', $task->project) || $this->updateStatus($user, $task));
    }

    /** Manajer menerima hasil tugas yang sudah selesai. */
    public function check(User $user, Task $task): bool
    {
        return $task->status === TaskStatus::Selesai
            && ! $task->checked_at
            && $task->project->status === ProjectStatus::Berjalan
            && $task->project->isManagedBy($user);
    }

    /** Manajer mengembalikan hasil kerja orang lain. Tugasnya sendiri cukup dibuka lagi. */
    public function sendBack(User $user, Task $task): bool
    {
        return $task->status === TaskStatus::Selesai
            && $task->assignee_id !== $user->id
            && $task->project->status === ProjectStatus::Berjalan
            && $task->project->isManagedBy($user);
    }
}
