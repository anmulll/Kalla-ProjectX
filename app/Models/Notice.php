<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Notifikasi di aplikasi untuk satu orang. */
class Notice extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return ['read_at' => 'datetime', 'emailed_at' => 'datetime'];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    /**
     * Pelakunya sendiri dan akun nonaktif tidak diberi tahu. Isi proyek juga tidak sampai ke yang tidak bisa membuka proyeknya,
     * kecuali undangan dan jadwal meeting: orang luar tim memang boleh diundang.
     *
     * @param  iterable<int|User>  $to
     */
    public static function send(iterable $to, User $by, string $kind, string $title, ?string $body, string $url, ?Project $project = null, ?\DateTimeInterface $at = null): void
    {
        $ids = collect($to)->map(fn (int|User $u) => $u instanceof User ? $u->id : $u)->reject(fn (int $id) => $id === $by->id);
        $people = User::active()->whereKey($ids)->get();
        if ($project && $kind !== 'meeting') {
            $people = $people->filter(fn (User $u) => $u->can('view', $project));
        }
        self::insert($people->pluck('id')
            ->map(fn (int $id) => [
                'user_id' => $id, 'project_id' => $project?->id, 'kind' => $kind, 'title' => $title, 'body' => $body, 'url' => $url,
                'created_at' => $at ?? now(), 'updated_at' => $at ?? now(),
            ])->values()->all());
    }
}
