<?php

namespace App\Policies;

use App\Enums\Role;
use App\Models\Approval;
use App\Models\User;

class ApprovalPolicy
{
    public function decide(User $user, Approval $approval): bool
    {
        return $user->role === Role::KepalaIct;
    }

    /** Manajer yang sekarang, bukan pengajunya, karena manajernya bisa saja sudah diganti. */
    public function withdraw(User $user, Approval $approval): bool
    {
        return $approval->project->isManagedBy($user);
    }
}
