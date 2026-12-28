<?php

namespace App\Models;

use App\Enums\ProjectStatus;
use App\Enums\TaskStatus;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class Task extends Model
{
    /** Jumlah tugas aktif dalam seminggu yang dianggap kelebihan beban. */
    public const OVERLOAD = 5;

    public const MESSAGES = [
        'start_date.after_or_equal' => 'Tanggal mulai tidak boleh sebelum proyek dimulai.',
        'due_date.before_or_equal' => 'Tenggat melewati tenggat proyek. Ajukan perubahan jadwal lebih dulu.',
    ];

    protected $guarded = [];

    /** Isian tugas di proyek ini, dari formulir maupun dari Excel. */
    public static function rules(Project $project): array
    {
        return [
            'depends_on' => 'array',
            'depends_on.*' => ['integer', 'distinct', Rule::exists('tasks', 'id')->where('project_id', $project->id)],
            'phase' => 'required|string|max:60',
            'title' => 'required|string|max:255',
            'description' => 'nullable|string|max:3000',
            'assignee_id' => ['required', Rule::exists('project_member', 'user_id')->where('project_id', $project->id)],
            'start_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:'.$project->start_date->toDateString()],
            'due_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:start_date', 'before_or_equal:'.$project->end_date->toDateString()],
        ];
    }

    protected function casts(): array
    {
        return ['status' => TaskStatus::class, 'start_date' => 'date', 'due_date' => 'date'];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assignee_id');
    }

    /** Meeting yang keputusannya menjadi tugas ini. */
    public function event(): BelongsTo
    {
        return $this->belongsTo(CalendarEvent::class);
    }

    /** Bukti pengerjaan. */
    public function files(): HasMany
    {
        return $this->hasMany(TaskFile::class);
    }

    public function logs(): HasMany
    {
        return $this->hasMany(TaskLog::class);
    }

    public function documents(): BelongsToMany
    {
        return $this->belongsToMany(Document::class);
    }

    /** Tugas yang harus selesai sebelum tugas ini dimulai. */
    public function dependencies(): BelongsToMany
    {
        return $this->belongsToMany(self::class, 'task_dependencies', 'task_id', 'depends_on_id')->orderBy('tasks.due_date')->orderBy('tasks.id');
    }

    /** Tugas yang menunggu tugas ini. */
    public function dependents(): BelongsToMany
    {
        return $this->belongsToMany(self::class, 'task_dependencies', 'depends_on_id', 'task_id')->orderBy('tasks.start_date')->orderBy('tasks.id');
    }

    /** Judul tugas yang ditunggu dan belum selesai. */
    public function waitingFor(): Collection
    {
        return $this->dependencies->where('status', '!=', TaskStatus::Selesai)->pluck('title')->values();
    }

    /** Apakah tugas ini akhirnya menunggu dirinya sendiri bila harus menunggu $before. */
    public function loops(array $before): bool
    {
        $links = DB::table('task_dependencies')->whereIn('task_id', self::where('project_id', $this->project_id)->select('id'))->get()->groupBy('task_id')->map->pluck('depends_on_id');
        $queue = array_map(intval(...), $before);
        $seen = [];
        while ($queue) {
            $id = array_pop($queue);
            if ($id === $this->id) {
                return true;
            }
            if (! isset($seen[$id])) {
                $seen[$id] = true;
                array_push($queue, ...($links[$id] ?? []));
            }
        }

        return false;
    }

    public function log(User $by, string $type, ?string $body = null, ?TaskStatus $status = null): void
    {
        $this->logs()->create(['user_id' => $by->id, 'type' => $type, 'body' => $body, 'status' => $status]);
    }

    public function url(): string
    {
        return "/proyek/$this->project_id/tugas/$this->id";
    }

    /** Hanya tugas selesai dan terhambat yang masuk riwayat proyek. Perubahan lain cukup di riwayat tugasnya. */
    public function recordStatus(User $by, TaskStatus $status, ?string $reason, ?\DateTimeInterface $at = null): void
    {
        if ($status === TaskStatus::Selesai) {
            $this->project->log($by, 'tugas', "menyelesaikan tugas $this->title", null, $at);
        } elseif ($status === TaskStatus::Terhambat) {
            $this->project->log($by, 'tugas', "menandai tugas $this->title terhambat", $reason, $at);
            Notice::send([$this->project->manager_id], $by, 'tugas', "Tugas terhambat: $this->title", $reason, $this->url(), $this->project, $at);
        }
    }

    /** Satu folder per tugas, supaya semua buktinya bisa dihapus sekaligus. */
    public function fileFolder(): string
    {
        return "bukti/$this->id";
    }

    /** Keadaan satu potongan batang progres. Lewat tenggat lebih penting daripada statusnya. */
    public function step(): string
    {
        return $this->status !== TaskStatus::Selesai && $this->due_date->lt(today()) ? 'terlambat' : $this->status->value;
    }

    /** Tugas belum selesai di proyek yang sedang berjalan. */
    public function scopeOpen(Builder $query): void
    {
        $query->where('tasks.status', '!=', TaskStatus::Selesai)
            ->whereHas('project', fn (Builder $q) => $q->where('status', ProjectStatus::Berjalan));
    }

    /** Tugas terbuka yang jadwalnya menyentuh minggu ini atau sudah lewat tenggat. */
    public function scopeActiveThisWeek(Builder $query): void
    {
        // Tugas terbuka dengan tenggat sebelum minggu ini pasti sudah lewat, jadi cukup memeriksa tanggal mulainya.
        $query->open()->where('tasks.start_date', '<=', today()->endOfWeek());
    }
}
