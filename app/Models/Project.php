<?php

namespace App\Models;

use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class Project extends Model
{
    protected $guarded = [];

    protected static function booted(): void
    {
        static::creating(fn (Project $p) => $p->initial_budget ??= $p->budget);
    }

    protected function casts(): array
    {
        return [
            'status' => ProjectStatus::class,
            'start_date' => 'date',
            'end_date' => 'date',
            'budget' => 'integer',
            'initial_budget' => 'integer',
            'spent' => 'integer',
        ];
    }

    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class);
    }

    public function manager(): BelongsTo
    {
        return $this->belongsTo(User::class, 'manager_id');
    }

    /** Template yang dipilih saat mengajukan. Isinya baru dipakai setelah proyek disetujui. */
    public function template(): BelongsTo
    {
        return $this->belongsTo(ProjectTemplate::class);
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
     * Mengubah rencana atau pengeluaran, lalu menghitung ulang realisasinya.
     * Proyek dikunci selama perubahan, supaya dua pencatatan bersamaan tidak saling menimpa.
     */
    public function changeExpenses(Closure $change): mixed
    {
        return DB::transaction(function () use ($change) {
            $project = self::whereKey($this->id)->lockForUpdate()->firstOrFail();
            $result = $change($project);
            $project->update(['spent' => $project->expenses()->sum('amount')]);

            return $result;
        });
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

    public function scopeVisibleTo(Builder $query, User $user): void
    {
        match ($user->role) {
            Role::Direksi, Role::Pemantau => null,
            Role::KepalaUnit => $query->where('projects.unit_id', $user->unit_id),
            Role::Manajer, Role::Anggota => $query->where(fn (Builder $q) => $q
                ->where('projects.manager_id', $user->id)
                ->orWhereHas('members', fn (Builder $m) => $m->whereKey($user->id))),
        };
    }

    /** Memuat angka untuk progress(), daysLate(), dan condition(), serta tugas menurut urutan mulainya untuk batang progres. */
    public function scopeWithHealth(Builder $query): void
    {
        $query
            ->with(['tasks' => fn ($q) => $q->orderBy('start_date')->orderBy('id')])
            ->withCount([
                'tasks',
                'tasks as done_count' => fn (Builder $q) => $q->where('status', TaskStatus::Selesai),
                'tasks as blocked_count' => fn (Builder $q) => $q->where('status', TaskStatus::Terhambat),
                'tasks as planned_count' => fn (Builder $q) => $q->where('due_date', '<=', today()),
            ])
            ->withMin(['tasks as oldest_due' => fn (Builder $q) => $q->where('status', '!=', TaskStatus::Selesai)], 'due_date');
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

    /** Anggaran tertinggi yang cukup disetujui Kepala Unit. Dihitung dari anggaran awal, supaya kenaikan besar tidak bisa dipecah. */
    public function budgetLimit(): int
    {
        return max($this->budget, intdiv($this->initial_budget * (100 + config('projectx.budget_limit_percent')), 100));
    }

    /** Selisih hari terbesar antara hari ini dan tenggat proyek atau tugas yang terlewati. */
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

    /** terlambat, berisiko, sesuai, atau null bila proyek tidak sedang berjalan. */
    public function condition(): ?string
    {
        return match (true) {
            $this->status !== ProjectStatus::Berjalan => null,
            $this->daysLate() > 0 => 'terlambat',
            $this->blocked_count > 0 => 'berisiko',
            default => 'sesuai',
        };
    }

    public function overBudget(): bool
    {
        return $this->spent > $this->budget;
    }
}
