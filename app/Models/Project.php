<?php

namespace App\Models;

use App\Enums\ApprovalStatus;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Support\Forecast;
use App\Support\Present;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Exists;

class Project extends Model
{
    use RemembersDates;

    protected $guarded = [];

    protected static function booted(): void
    {
        static::creating(function (Project $p) {
            $p->initial_end_date ??= $p->end_date;
        });
    }

    protected function casts(): array
    {
        return [
            'status' => ProjectStatus::class,
            'start_date' => 'date',
            'end_date' => 'date',
            'initial_end_date' => 'date',
            'budget' => 'integer',
            'spent' => 'integer',
            'draft_missing' => 'array',
        ];
    }

    /** Unit yang memakai hasil proyek. Kosong berarti semua unit. */
    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class)->withDefault(['name' => 'Semua unit', 'sector' => 'Seluruh grup']);
    }

    /** Daftar tugas proyek ini, di bawah /tugas. */
    public function tasksUrl(): string
    {
        return "/tugas/proyek/$this->id";
    }

    public function manager(): BelongsTo
    {
        return $this->belongsTo(User::class, 'manager_id');
    }

    /** Masih bisa dilengkapi lalu diajukan: belum pernah diajukan, dikembalikan, atau ditarik. */
    public function isDraft(): bool
    {
        return in_array($this->status, [ProjectStatus::Draf, ProjectStatus::Ditolak, ProjectStatus::Ditarik], true);
    }

    /** Rencananya belum dikunci dan penanggung jawab tugasnya belum dikabari. */
    public function isPlanning(): bool
    {
        return $this->isDraft() || $this->status === ProjectStatus::Persiapan;
    }

    public function isManagedBy(User $user): bool
    {
        return $user->role === Role::Manajer && $this->manager_id === $user->id;
    }

    /** Manajer lama tetap di tim, supaya tugas yang masih dipegangnya tidak kehilangan penanggung jawab. */
    public function assignManager(int $id): void
    {
        $this->update(['manager_id' => $id]);
        $this->members()->syncWithoutDetaching([$id]);
    }

    /** Aturan isian untuk memilih orang dari tim proyek ini. Akun nonaktif tidak bisa dipilih. */
    public function memberRule(): Exists
    {
        return Rule::exists('project_member', 'user_id')->where('project_id', $this->id)
            ->where(fn ($q) => $q->whereIn('user_id', User::active()->select('id')));
    }

    public function members(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'project_member')->withPivot('duty')->orderBy('name');
    }

    public function tasks(): HasMany
    {
        return $this->hasMany(Task::class);
    }

    public function events(): HasMany
    {
        return $this->hasMany(CalendarEvent::class);
    }

    public function logs(): HasMany
    {
        return $this->hasMany(ProjectLog::class);
    }

    public function log(User $by, string $kind, string $text, ?string $detail = null, ?\DateTimeInterface $at = null): void
    {
        $this->logs()->create(['user_id' => $by->id, 'kind' => $kind, 'text' => $text, 'detail' => $detail, 'created_at' => $at ?? now()]);
    }

    public function approvals(): HasMany
    {
        return $this->hasMany(Approval::class);
    }

    public function documents(): HasMany
    {
        return $this->hasMany(Document::class);
    }

    public function feedback(): HasMany
    {
        return $this->hasMany(Feedback::class);
    }

    public function budgetItems(): HasMany
    {
        return $this->hasMany(BudgetItem::class);
    }

    public function expenses(): HasMany
    {
        return $this->hasMany(Expense::class);
    }

    /**
     * Mengubah rencana atau pengeluaran, lalu menghitung ulang realisasinya dan mengabarkan bila mendekati atau melebihi anggaran.
     * Proyek dikunci selama perubahan, supaya dua pencatatan bersamaan tidak saling menimpa.
     */
    public function changeExpenses(User $by, Closure $change): mixed
    {
        return DB::transaction(function () use ($by, $change) {
            $project = self::whereKey($this->id)->lockForUpdate()->firstOrFail();
            $result = $change($project);
            $before = $project->spent;
            $project->update(['spent' => $project->expenses()->sum('amount')]);
            $project->announceSpending($by, $before);

            return $result;
        });
    }

    /** Hanya saat batasnya baru terlewati, supaya tidak berulang di setiap pengeluaran berikutnya. Pencatatannya tidak ditahan, karena uangnya sudah keluar. */
    private function announceSpending(User $by, int $before): void
    {
        $near = $this->budget * config('projectx.budget_warning_percent') / 100;
        $over = $this->overBudget() && $before <= $this->budget;
        if (! $over && ! ($this->spent >= $near && $before < $near)) {
            return;
        }
        $title = $over ? 'Over budget' : 'Budget terpakai '.intdiv($this->spent * 100, $this->budget).'%';
        Notice::send([$this->manager_id, ...User::heads()->pluck('id')], $by, 'anggaran', "$title: $this->name", Present::rupiah($this->spent).' dari '.Present::rupiah($this->budget), "/proyek/$this->id/anggaran", $this);
    }

    public function risks(): HasMany
    {
        return $this->hasMany(Risk::class);
    }

    /** Feedback dari orang lain yang belum dijawab manajer proyek. */
    public function openFeedback(): HasMany
    {
        return $this->feedback()->whereNull('handled_at')
            ->whereRaw('feedback.author_id <> (SELECT p.manager_id FROM projects p WHERE p.id = feedback.project_id)');
    }

    /** Warna penanda proyek, 1 sampai 5 (token chart KALLA). */
    public function colour(): int
    {
        return $this->color ?: $this->id % 5 + 1;
    }

    /** Orang ICT yang bisa melihat proyek ini, jadi bisa disebut di catatan tugasnya. */
    public function mentionable(): Collection
    {
        return User::active()->where('role', '!=', Role::Pengguna)->where(fn (Builder $q) => $q
            ->where('role', Role::KepalaIct)->orWhere('id', $this->manager_id)->orWhereHas('projects', fn (Builder $p) => $p->whereKey($this->id)))
            ->orderBy('name')->get();
    }

    /** Yang disebut dengan @Nama Lengkap. Nama terpanjang dicocokkan dulu, supaya "@Rizky Aditya" bukan "@Rizky". */
    public function mentioned(string $body): Collection
    {
        $people = $this->mentionable();
        $names = $people->pluck('name')->sortByDesc(fn (string $n) => mb_strlen($n))->map(fn (string $n) => preg_quote($n, '/'))->implode('|');
        preg_match_all("/(?<![\\p{L}\\p{N}])@($names)(?![\\p{L}\\p{N}])/iu", $body, $found);
        $found = array_map(mb_strtolower(...), $found[1]);

        return $people->filter(fn (User $u) => in_array(mb_strtolower($u->name), $found, true));
    }

    public function scopeVisibleTo(Builder $query, User $user): void
    {
        match ($user->role) {
            Role::KepalaIct => null,
            // Yang belum disetujui masih urusan ICT.
            Role::Pengguna => $query->whereNotIn('projects.status', [ProjectStatus::Draf, ProjectStatus::Diajukan, ProjectStatus::Ditolak, ProjectStatus::Ditarik])
                ->where(fn (Builder $q) => $q->whereNull('projects.unit_id')->orWhere('projects.unit_id', $user->unit_id)),
            Role::Manajer, Role::Anggota => $query->where(fn (Builder $q) => $q
                ->where('projects.manager_id', $user->id)
                ->orWhereHas('members', fn (Builder $m) => $m->whereKey($user->id))),
        };
    }

    /**
     * Memuat angka untuk progress(), daysLate(), dan condition(), serta tugas menurut urutan mulainya untuk batang progres.
     * Memakai tenggat rencana, supaya keterlambatan tidak hilang saat manajer menggeser tenggat tugas.
     */
    public function scopeWithHealth(Builder $query): void
    {
        $query
            ->with(['tasks' => fn ($q) => $q->with('dependencies')->orderBy('start_date')->orderBy('id')])
            ->withCount([
                'tasks',
                'tasks as done_count' => fn (Builder $q) => $q->where('status', TaskStatus::Selesai),
                'tasks as blocked_count' => fn (Builder $q) => $q->where('status', TaskStatus::Terhambat),
                'tasks as planned_count' => fn (Builder $q) => $q->where('planned_due_date', '<=', today()),
            ])
            ->withMin(['tasks as oldest_due' => fn (Builder $q) => $q->where('status', '!=', TaskStatus::Selesai)], 'planned_due_date');
    }

    /** Cukup untuk progress(), tanpa memuat semua tugas. */
    public function scopeWithProgress(Builder $query): void
    {
        $query->withCount(['tasks', 'tasks as done_count' => fn (Builder $q) => $q->where('status', TaskStatus::Selesai)]);
    }

    public function progress(): int
    {
        return $this->tasks_count ? (int) floor($this->done_count / $this->tasks_count * 100) : 0;
    }

    /**
     * Kemajuan menurut bobot tugas, dalam persen. Tugas yang lebih lama lebih berarti daripada yang singkat. Butuh relasi tasks.
     *
     * @return array{done: int, plan: int}
     */
    public function work(): array
    {
        $total = max(1, $this->tasks->sum('weight'));
        $share = fn ($tasks) => intdiv($tasks->sum('weight') * 100, $total);

        return ['done' => $share($this->tasks->where('status', TaskStatus::Selesai)), 'plan' => $share($this->tasks->filter(fn (Task $t) => $t->planned_due_date->lte(today())))];
    }

    /**
     * Yang masih harus dibereskan sebelum serah terima. unproven, tugas selesai tanpa bukti, hanya keterangan.
     *
     * @return array{tasks: int, unchecked: int, risks: int, feedback: int, pending: int, unproven: int}
     */
    public function closing(): array
    {
        $finished = fn () => $this->tasks()->where('status', TaskStatus::Selesai);

        return [
            'tasks' => $this->tasks()->where('status', '!=', TaskStatus::Selesai)->count(),
            'unchecked' => $finished()->whereNull('checked_at')->count(),
            'risks' => $this->risks()->where('status', '!=', 'ditutup')->count(),
            'feedback' => $this->openFeedback()->count(),
            'pending' => $this->approvals()->where('status', ApprovalStatus::Menunggu)->get()->reject->isHandover()->count(),
            'unproven' => $finished()->doesntHave('files')->count(),
        ];
    }

    /** null bila proyek siap diserahterimakan. */
    public function closingProblem(): ?string
    {
        if (! $this->tasks()->exists()) {
            return 'Project ini belum punya task.';
        }
        $left = array_filter($this->closing());
        $labels = ['tasks' => 'task belum done', 'unchecked' => 'task belum di-review', 'risks' => 'risk belum di-close', 'feedback' => 'feedback belum dibalas', 'pending' => 'request menunggu approval'];
        $problems = collect($labels)->intersectByKeys($left)->map(fn (string $label, string $key) => "$left[$key] $label");

        return $problems->isEmpty() ? null : 'Belum bisa di-handover: '.$problems->implode(', ').'.';
    }

    /** null bila rencananya siap dijalankan. */
    public function startingProblem(): ?string
    {
        $late = $this->tasks()->where('due_date', '<', today())->count();
        $missing = array_diff(['SRS', 'Arsitektur'], $this->documents()->pluck('kind')->all());

        return match (true) {
            ! $this->tasks()->exists() => 'Tambahkan minimal satu task sebelum start project.',
            $missing !== [] => 'Tambahkan dokumen '.implode(' dan ', $missing).' sebelum start project.',
            $late > 0 => "$late task sudah overdue sebelum project dimulai. Atur ulang tanggalnya.",
            $this->end_date->lt(today()) => 'Deadline project sudah lewat. Request perubahan jadwal lebih dulu.',
            default => null,
        };
    }

    /** Selisih hari terbesar antara hari ini dan tenggat proyek atau tenggat rencana tugas yang terlewati. */
    public function daysLate(): int
    {
        if ($this->status !== ProjectStatus::Berjalan) {
            return 0;
        }

        $earliest = $this->end_date;
        if ($this->oldest_due && ($due = Carbon::parse($this->oldest_due))->lt($earliest)) {
            $earliest = $due;
        }

        return max(0, (int) $earliest->diffInDays(today()));
    }

    /** terlambat, berisiko, sesuai, atau null bila proyek tidak sedang berjalan. Tanpa tugas ikut berisiko, karena kemajuannya tidak bisa diukur. Begitu juga bila perkiraan selesainya lewat tenggat. */
    public function condition(): ?string
    {
        return match (true) {
            $this->status !== ProjectStatus::Berjalan => null,
            $this->daysLate() > 0 => 'terlambat',
            $this->blocked_count > 0 || ! $this->tasks_count || Forecast::of($this)['end'] => 'berisiko',
            default => 'sesuai',
        };
    }

    /** Tugas yang membuat proyek ini terlambat atau berisiko: yang paling lama lewat dari rencana, yang terhambat, atau pangkal perkiraan mundurnya. Butuh withHealth(). */
    public function mainProblem(): ?Task
    {
        if ($this->status !== ProjectStatus::Berjalan) {
            return null;
        }
        $open = $this->tasks->where('status', '!=', TaskStatus::Selesai)->sortBy('planned_due_date');

        return $open->first(fn (Task $t) => $t->planned_due_date->lt(today())) ?? $open->firstWhere('status', TaskStatus::Terhambat) ?? $open->firstWhere('id', Forecast::of($this)['root']);
    }

    public function overBudget(): bool
    {
        return $this->spent > $this->budget;
    }
}
