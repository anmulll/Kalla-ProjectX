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

    /** Acara proyek hanya bisa diubah selama pembuatnya masih boleh menjadwalkan di proyek itu. */
    public function update(User $user, CalendarEvent $event): bool
    {
        return $event->created_by === $user->id && (! $event->project_id || $user->can('addEvent', $event->project));
    }

    /** Meeting yang sudah punya notulen tetap tersimpan sebagai catatan proyek. */
    public function delete(User $user, CalendarEvent $event): bool
    {
        return $event->created_by === $user->id && ! $event->minutes_at;
    }
}
