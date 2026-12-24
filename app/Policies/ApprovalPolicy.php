<?php

namespace App\Policies;

use App\Enums\Role;
use App\Models\Approval;
use App\Models\User;

class ApprovalPolicy
{
    public function decide(User $user, Approval $approval): bool
    {
        return $user->role === $approval->decidingRole()
            && ($user->role === Role::Direksi || $user->unit_id === $approval->project->unit_id);
    }
}
