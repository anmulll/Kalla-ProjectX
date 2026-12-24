<?php

namespace App\Policies;

use App\Enums\ApprovalType;
use App\Enums\Role;
use App\Models\Approval;
use App\Models\User;

class ApprovalPolicy
{
    public function decide(User $user, Approval $approval): bool
    {
        return $approval->type === ApprovalType::ProyekBaru
            ? $user->role === Role::Direksi
            : $user->role === Role::KepalaUnit && $user->unit_id === $approval->project->unit_id;
    }
}
