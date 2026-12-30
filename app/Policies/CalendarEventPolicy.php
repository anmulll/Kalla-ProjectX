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
        return $user->role === Role::KepalaIct;
    }

    /** Acara proyek hanya bisa diubah pembuatnya. Bila pembuatnya tidak lagi boleh menjadwalkan di sana, manajer yang sekarang mengambil alih. */
    public function update(User $user, CalendarEvent $event): bool
    {
        // Acara umum mengikuti aturan yang sama: pembuatnya selama masih Kepala ICT, kalau tidak Kepala ICT yang sekarang.
        if (! $event->project_id) {
            return $this->create($user) && ($event->created_by === $user->id || $event->creator->cannot('create', CalendarEvent::class));
        }

        return $user->can('addEvent', $event->project)
            && ($event->created_by === $user->id || ($event->project->isManagedBy($user) && $event->creator->cannot('addEvent', $event->project)));
    }

    /** Meeting yang sudah punya notulen tetap tersimpan sebagai catatan proyek. */
    public function delete(User $user, CalendarEvent $event): bool
    {
        return ! $event->minutes_at && $this->update($user, $event);
    }
}
