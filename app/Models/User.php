<?php

namespace App\Models;

use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory;

    // role, unit_id, dan izin sengaja tidak bisa diisi massal.
    protected $fillable = ['name', 'email', 'password'];

    protected $hidden = ['password', 'remember_token'];

    protected function casts(): array
    {
        return ['password' => 'hashed', 'role' => Role::class, 'manages_accounts' => 'boolean', 'must_change_password' => 'boolean', 'disabled_at' => 'datetime', 'muted_alerts' => 'array'];
    }

    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class);
    }

    /** Proyek yang diikutinya sebagai anggota tim. Manajer proyek selalu termasuk anggota. */
    public function projects(): BelongsToMany
    {
        return $this->belongsToMany(Project::class, 'project_member')->orderBy('name');
    }

    public function tasks(): HasMany
    {
        return $this->hasMany(Task::class, 'assignee_id');
    }

    public function managed(): HasMany
    {
        return $this->hasMany(Project::class, 'manager_id');
    }

    public function risks(): HasMany
    {
        return $this->hasMany(Risk::class, 'owner_id');
    }

    /** Akun yang bisa masuk, dipilih, dan diberi notifikasi. */
    public function scopeActive(Builder $query): void
    {
        $query->whereNull('disabled_at');
    }

    /** Kepala ICT, yang memutuskan semua pengajuan. */
    public function scopeHeads(Builder $query): void
    {
        $query->active()->where('role', Role::KepalaIct);
    }

    /** Memuat yang masih dipegang di proyek yang belum selesai, untuk held(). */
    public function scopeWithHeld(Builder $query): void
    {
        $query->with(self::unfinishedProjects())->withCount(self::unfinishedWork());
    }

    private static function unfinishedProjects(): array
    {
        return ['managed' => fn ($q) => $q->whereIn('status', ProjectStatus::unfinished())->orderBy('name')];
    }

    private static function unfinishedWork(): array
    {
        $unfinished = fn ($q) => $q->whereIn('status', ProjectStatus::unfinished());

        return [
            'tasks as held_tasks' => fn ($q) => $q->where('tasks.status', '!=', TaskStatus::Selesai)->whereHas('project', $unfinished),
            'risks as held_risks' => fn ($q) => $q->where('risks.status', '!=', 'ditutup')->whereHas('project', $unfinished),
        ];
    }

    /** @return array{projects: list<string>, tasks: int, risks: int} */
    public function held(): array
    {
        if ($this->held_tasks === null) {
            $this->load(self::unfinishedProjects())->loadCount(self::unfinishedWork());
        }

        return ['projects' => $this->managed->pluck('name')->all(), 'tasks' => $this->held_tasks, 'risks' => $this->held_risks];
    }

    public function heldText(): string
    {
        ['projects' => $projects, 'tasks' => $tasks, 'risks' => $risks] = $this->held();
        $list = collect([
            $projects ? 'project '.implode(', ', $projects) : null,
            $tasks ? "$tasks task" : null,
            $risks ? "$risks risk" : null,
        ])->filter()->join(', ', ' dan ');

        return "$this->name masih memegang $list. Reassign lebih dulu.";
    }

    /** Tim proyek yang sudah selesai tetap seperti saat proyek itu berjalan. */
    public function leaveOpenTeams(User $by): void
    {
        foreach ($this->projects()->whereIn('status', ProjectStatus::unfinished())->get() as $project) {
            $project->members()->detach($this);
            $project->log($by, 'tim', "mengeluarkan $this->name dari tim");
        }
    }

    /** Untuk proyek yang tidak lagi boleh dilihatnya: notifikasinya dihapus dan undangan meeting yang belum lewat dilepas. */
    public function leaveProjects(iterable $ids): void
    {
        $ids = collect($ids)->all();
        Notice::where('user_id', $this->id)->whereIn('project_id', $ids)->delete();
        CalendarEvent::whereIn('project_id', $ids)->where('starts_at', '>', now())->get()->each(fn (CalendarEvent $e) => $e->attendees()->detach($this));
    }

    /** Mengisi kata sandi sementara dan mengembalikannya untuk ditampilkan satu kali. Belum disimpan. Huruf yang mirip angka tidak dipakai. */
    public function issuePassword(): string
    {
        $letters = 'abcdefghjkmnpqrstuvwxyz23456789';
        $password = implode('-', str_split(implode('', array_map(fn () => $letters[random_int(0, strlen($letters) - 1)], range(1, 12))), 4));
        $this->forceFill(['password' => $password, 'must_change_password' => true]);

        return $password;
    }
}
