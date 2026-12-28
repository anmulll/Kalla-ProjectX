<?php

namespace App\Models;

use App\Enums\Role;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CalendarEvent extends Model
{
    protected $table = 'events';

    protected $guarded = [];

    protected function casts(): array
    {
        return ['starts_at' => 'datetime', 'ends_at' => 'datetime', 'minutes_at' => 'datetime'];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** Penulis notulen yang terakhir. */
    public function minutesAuthor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'minutes_by');
    }

    /** Tindak lanjut: tugas yang dibuat dari meeting ini. */
    public function tasks(): HasMany
    {
        return $this->hasMany(Task::class, 'event_id');
    }

    /** @return list<string> Keputusan meeting, satu per baris. */
    public function decisionLines(): array
    {
        return array_values(array_filter(array_map(trim(...), explode("\n", (string) $this->decisions))));
    }

    public function when(): string
    {
        return $this->starts_at->translatedFormat('l, j M Y, H.i').($this->location ? ", $this->location" : '');
    }

    /** Orang luar tim yang diundang tidak bisa membuka proyeknya, jadi diarahkan ke Kalender. */
    public function notify(iterable $ids, User $by, string $title, ?string $body = null, ?\DateTimeInterface $at = null): void
    {
        $meeting = $this->project_id && $this->type === 'meeting' && $this->exists;
        [$inside, $outside] = User::whereKey($ids)->get()->partition(fn (User $u) => $meeting && $u->can('view', $this->project));
        foreach ([[$inside, "/proyek/$this->project_id/meeting/$this->id"], [$outside, '/kalender?bulan='.$this->starts_at->format('Y-m')]] as [$to, $url]) {
            Notice::send($to, $by, 'meeting', $title, $body ?? $this->when(), $url, $this->project, $at);
        }
    }

    public function recordMinutes(User $by, ?\DateTimeInterface $at = null): void
    {
        $decisions = implode("\n", $this->decisionLines()) ?: null;
        $this->project->log($by, 'meeting', "mencatat notulen $this->title", $decisions, $at);
        $this->notify([...$this->attendees()->pluck('users.id'), $this->project->manager_id], $by, "Notulen tersedia: $this->title", $decisions, $at);
    }

    public function attendees(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'event_attendee', 'event_id')->orderBy('name');
    }

    /** Tanda isi notulen. Formulir mengirimnya balik, supaya tulisan orang lain yang masuk lebih dulu tidak tertimpa. */
    public function revision(): ?string
    {
        return $this->minutes_at ? md5("$this->minutes\n$this->decisions") : null;
    }

    /** Acara umum ICT untuk orang ICT, acara proyek yang boleh dilihat, dan acara yang mengundang pengguna. */
    public function scopeVisibleTo(Builder $query, User $user): void
    {
        $query->where(fn (Builder $q) => $q
            ->when($user->role !== Role::Pengguna, fn (Builder $all) => $all->whereNull('project_id'))
            ->orWhereHas('project', fn (Builder $p) => $p->visibleTo($user))
            ->orWhereHas('attendees', fn (Builder $a) => $a->whereKey($user->id)));
    }
}
