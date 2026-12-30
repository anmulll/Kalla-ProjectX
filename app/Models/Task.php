<?php

namespace App\Models;

use App\Enums\ProjectStatus;
use App\Enums\TaskStatus;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class Task extends Model
{
    use RemembersDates;

    /** Jumlah tugas aktif dalam seminggu yang dianggap kelebihan beban. */
    public const OVERLOAD = 5;

    public const PRIORITIES = ['tinggi' => 'High', 'normal' => 'Normal', 'rendah' => 'Low'];

    public const MESSAGES = [
        'start_date.after_or_equal' => 'Tanggal mulai tidak boleh sebelum project dimulai.',
        'due_date.before_or_equal' => 'Deadline melewati deadline project. Request perubahan jadwal lebih dulu.',
        'depends_on.max' => 'Satu task maksimal menunggu 100 task lain.',
    ];

    protected $guarded = [];

    protected static function booted(): void
    {
        static::creating(fn (Task $t) => $t->planned_due_date ? null : $t->plan());
        // Dibuka lagi berarti hasilnya perlu diperiksa lagi.
        static::saving(function (Task $t) {
            if ($t->status !== TaskStatus::Selesai) {
                $t->checked_at = null;
            }
            // Mengubah alasannya tidak memulai hitungan dari awal.
            $t->blocked_at = $t->status === TaskStatus::Terhambat ? $t->blocked_at ?? now() : null;
        });
    }

    /** Isian tugas di proyek ini, dari formulir maupun dari Excel. */
    public static function rules(Project $project): array
    {
        return [
            // Pemeriksaan lingkaran menelusuri tiap task yang dipilih, jadi jumlahnya dibatasi.
            'depends_on' => 'array|max:100',
            'depends_on.*' => ['integer', 'distinct', Rule::exists('tasks', 'id')->where('project_id', $project->id)],
            'phase' => 'required|string|max:60',
            'title' => 'required|string|max:255',
            'description' => 'nullable|string|max:3000',
            'assignee_id' => ['required', $project->memberRule()],
            'start_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:'.$project->start_date->toDateString()],
            'due_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:start_date', 'before_or_equal:'.$project->end_date->toDateString()],
            'hours' => 'nullable|integer|between:1,2000',
            'priority' => ['sometimes', 'required', Rule::in(array_keys(self::PRIORITIES))],
        ];
    }

    /** Tenggat dan lama yang berlaku sekarang menjadi rencananya. Bobot tugas adalah lama rencananya dalam hari. */
    public function plan(): void
    {
        $this->planned_due_date = $this->due_date;
        $this->weight = max(1, (int) $this->start_date->diffInDays($this->due_date) + 1);
    }

    protected function casts(): array
    {
        return ['status' => TaskStatus::class, 'start_date' => 'date', 'due_date' => 'date', 'planned_due_date' => 'date', 'checked_at' => 'datetime', 'blocked_at' => 'datetime'];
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

    /** Checklist. */
    public function items(): HasMany
    {
        return $this->hasMany(TaskItem::class);
    }

    /** Jumlah checklist dan catatan yang tampil di kartu tugas. Dipakai lewat withCount atau loadCount. */
    public static function cardCounts(): array
    {
        return ['items', 'items as items_done' => fn (Builder $q) => $q->where('done', true), 'logs as notes_count' => fn (Builder $q) => $q->where('type', 'catatan')];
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

    /** Hari sejak tugas ini seharusnya dimulai, padahal tidak ada yang ditunggu. null bila tidak begitu. */
    public function startOverdue(): ?int
    {
        if ($this->status !== TaskStatus::Belum || ! $this->start_date->lt(today()) || $this->project->status !== ProjectStatus::Berjalan || $this->waitingFor()->isNotEmpty()) {
            return null;
        }

        return (int) $this->start_date->diffInDays(today());
    }

    public function url(): string
    {
        return "/tugas/$this->id";
    }

    /** Hanya tugas selesai dan terhambat yang masuk riwayat proyek. Perubahan lain cukup di riwayat tugasnya. */
    public function recordStatus(User $by, TaskStatus $status, ?string $reason, ?\DateTimeInterface $at = null): void
    {
        if ($status === TaskStatus::Selesai) {
            $this->project->log($by, 'tugas', "menyelesaikan task $this->title", null, $at);
        } elseif ($status === TaskStatus::Terhambat) {
            $this->project->log($by, 'tugas', "menandai task $this->title blocked", $reason, $at);
            Notice::send([$this->project->manager_id], $by, 'tugas', "Task blocked: $this->title", $reason, $this->url(), $this->project, $at);
        }
    }

    /** Kabar status yang belum dibaca manajer tidak berlaku lagi begitu statusnya berubah. Mengembalikan jumlah yang ditarik. */
    public function withdrawStatusNotices(): int
    {
        return $this->unreadNotices($this->project->manager_id, ['Task done: ', 'Task blocked: ', 'Tidak lagi blocked: ', 'Task dibuka lagi: '])->delete();
    }

    /** Kabar ke Kepala ICT tidak perlu dibaca lagi setelah hambatannya selesai. */
    public function closeEscalation(): void
    {
        Notice::where('url', $this->url())->where('title', 'like', 'Blocked % hari: %')->whereNull('read_at')->update(['read_at' => now()]);
    }

    /** Status yang diubah orang lain dikabarkan ke penanggung jawabnya. undo: bila kabar sebelumnya belum dibaca, cukup ditarik. */
    public function tellAssignee(User $by, bool $undo): void
    {
        $withdrawn = $this->unreadNotices($this->assignee_id, ['Status task Anda diubah: '])->delete();
        if (! $undo || ! $withdrawn) {
            Notice::send([$this->assignee_id], $by, 'tugas', "Status task Anda diubah: $this->title", "Menjadi {$this->status->label()} oleh $by->name".($this->blocked_reason ? ". $this->blocked_reason" : ''), $this->url(), $this->project);
        }
    }

    /** Memberi tahu penanggung jawab tugas berikutnya yang sekarang tidak menunggu apa pun lagi. */
    public function release(User $by): void
    {
        foreach ($this->dependents()->where('status', TaskStatus::Belum)->with('dependencies')->get() as $next) {
            if ($next->waitingFor()->isEmpty()) {
                $next->unreadNotices($next->assignee_id, ['Menunggu lagi: '])->delete();
                Notice::send([$next->assignee_id], $by, 'tugas', "Task bisa dimulai: $next->title", "$this->title sudah done", $next->url(), $this->project);
            }
        }
    }

    /** Kebalikan release: tugas ini dibuka lagi, jadi tugas berikutnya kembali menunggu. Status tugas berikutnya tidak diubah. */
    public function hold(User $by): void
    {
        foreach ($this->dependents()->with('dependencies')->get() as $next) {
            if ($next->waitingFor()->count() > 1) {
                continue; // sejak awal masih menunggu tugas lain
            }
            $withdrawn = $next->unreadNotices($next->assignee_id, ['Task bisa dimulai: '])->delete();
            if ($next->status !== TaskStatus::Belum || ! $withdrawn) {
                $title = $next->status === TaskStatus::Selesai ? 'Periksa lagi' : 'Menunggu lagi';
                Notice::send([$next->assignee_id], $by, 'tugas', "$title: $next->title", "$this->title dibuka lagi", $next->url(), $this->project);
            }
        }
    }

    private function unreadNotices(int $userId, array $titles): Builder
    {
        return Notice::where('user_id', $userId)->where('url', $this->url())->whereNull('read_at')
            ->where(fn ($q) => collect($titles)->each(fn (string $title) => $q->orWhere('title', 'like', "$title%")));
    }

    /** Satu folder per tugas, supaya semua buktinya bisa dihapus sekaligus. */
    public function fileFolder(): string
    {
        return "bukti/$this->id";
    }

    /** Keadaan satu potongan batang progres. Lewat tenggat lebih penting daripada statusnya. planned: diukur dari tenggat rencana, untuk progres proyek. */
    public function step(bool $planned = false): string
    {
        return $this->status !== TaskStatus::Selesai && ($planned ? $this->planned_due_date : $this->due_date)->lt(today()) ? 'terlambat' : $this->status->value;
    }

    /** Kabar terakhir tentang kemajuannya: status, bukti, atau catatan penanggung jawabnya. Dipakai lewat withMax atau loadMax. */
    public static function news(): array
    {
        return ['logs as news_at' => fn (Builder $q) => $q->where(fn (Builder $q) => $q
            ->whereIn('task_logs.type', ['status', 'bukti', 'kembali'])
            ->orWhere(fn (Builder $q) => $q->where('task_logs.type', 'catatan')->whereColumn('task_logs.user_id', 'tasks.assignee_id')))];
    }

    /** Berapa hari tugas yang sedang dikerjakan ini tanpa kabar, atau null bila belum lama. Butuh news(). */
    public function quietDays(): ?int
    {
        if ($this->status !== TaskStatus::Berjalan || ! array_key_exists('news_at', $this->attributes)) {
            return null;
        }
        $days = (int) Carbon::parse($this->news_at ?? $this->start_date)->startOfDay()->diffInDays(today());

        return $days >= config('projectx.news_days') ? $days : null;
    }

    /** Tugas belum selesai di proyek yang sedang berjalan. */
    /** Tugas beberapa proyek lengkap dengan isi kartunya, urut tanggal mulai, untuk timeline. */
    public function scopeForTimeline(Builder $query, array $projectIds): void
    {
        $query->whereIn('project_id', $projectIds)->with(['project.members', 'assignee', 'dependencies'])
            ->withCount(self::cardCounts())->withMax(self::news(), 'created_at')->orderBy('start_date')->orderBy('id');
    }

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
