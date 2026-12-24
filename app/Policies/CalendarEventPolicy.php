<?php

namespace App\Policies;

use App\Enums\Role;
use App\Models\CalendarEvent;
use App\Models\User;

class CalendarEventPolicy
{
    /** Acara umum. Acara proyek memakai ProjectPolicy::addEvent. */
    public function create(User $user): bool
    {
        return in_array($user->role, [Role::Direksi, Role::KepalaUnit], true);
    }

    public function delete(User $user, CalendarEvent $event): bool
    {
        return $event->created_by === $user->id;
    }
}
