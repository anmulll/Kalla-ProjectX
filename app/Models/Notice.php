<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Cache;

/** Notifikasi di aplikasi untuk satu orang. */
class Notice extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return ['read_at' => 'datetime'];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    /** Tugas terbuka milik pengguna yang tenggatnya paling lama dua hari lagi atau sudah lewat. Satu kali per tugas dan tenggat. */
    public static function remind(User $user): void
    {
        // Setiap halaman disegarkan tiap 15 detik, jadi cukup diperiksa sekali per menit.
        if (! Cache::add("tenggat:$user->id", true, 60)) {
            return;
        }
        $known = self::where('user_id', $user->id)->where('kind', 'tenggat')->get(['title', 'body', 'url'])->map(fn (self $n) => "$n->title|$n->body|$n->url")->flip();
        $rows = Task::open()->where('assignee_id', $user->id)->where('due_date', '<=', today()->addDays(2))->with('project')->get()
            ->map(fn (Task $t) => [
                'user_id' => $user->id, 'project_id' => $t->project_id, 'kind' => 'tenggat',
                'title' => ($t->due_date->lt(today()) ? 'Lewat tenggat: ' : 'Tenggat dekat: ').$t->title,
                'body' => "{$t->project->name}, tenggat {$t->due_date->translatedFormat('j M Y')}",
                'url' => $t->url(), 'created_at' => now(), 'updated_at' => now(),
            ])->reject(fn (array $row) => $known->has("{$row['title']}|{$row['body']}|{$row['url']}"));
        self::insert($rows->values()->all());
    }

    /**
     * Pelakunya sendiri tidak diberi tahu.
     *
     * @param  iterable<int|User>  $to
     */
    public static function send(iterable $to, User $by, string $kind, string $title, ?string $body, string $url, ?Project $project = null, ?\DateTimeInterface $at = null): void
    {
        self::insert(collect($to)->map(fn (int|User $u) => $u instanceof User ? $u->id : $u)->unique()->reject(fn (int $id) => $id === $by->id)
            ->map(fn (int $id) => [
                'user_id' => $id, 'project_id' => $project?->id, 'kind' => $kind, 'title' => $title, 'body' => $body, 'url' => $url,
                'created_at' => $at ?? now(), 'updated_at' => $at ?? now(),
            ])->values()->all());
    }
}
