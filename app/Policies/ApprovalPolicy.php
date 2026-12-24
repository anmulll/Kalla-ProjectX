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
        return $user->id !== $approval->requested_by
            && $user->role === $approval->decidingRole()
            && ($user->role === Role::Direksi || $user->unit_id === $approval->project->unit_id);
    }

    /** Manajer yang sekarang juga boleh menarik, karena pengajunya bisa saja sudah diganti. */
    public function withdraw(User $user, Approval $approval): bool
    {
        return $user->id === $approval->requested_by
            || ($approval->type !== ApprovalType::ProyekBaru && $approval->project->isManagedBy($user));
    }
}
