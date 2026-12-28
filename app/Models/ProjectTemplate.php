<?php

namespace App\Models;

use App\Enums\Role;
use App\Enums\TaskStatus;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Susunan proyek yang bisa dipakai lagi. content:
 * days: lama proyek asalnya. tasks: start dan end dalam hari sejak proyek dimulai, after berisi urutan tugas yang ditunggu.
 * costs: bagian tiap kategori dari anggaran, dalam persen. risks: risiko tanpa pemegang.
 */
class ProjectTemplate extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return ['content' => 'array'];
    }

    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** Template bawaan dan template unit sendiri, untuk yang boleh mengajukan proyek. */
    public function scopeVisibleTo(Builder $query, User $user): void
    {
        $user->can('create', Project::class)
            ? $query->where(fn (Builder $q) => $q->whereNull('unit_id')->orWhere('unit_id', $user->unit_id))
            : $query->whereRaw('1 = 0');
    }

    public function canDelete(User $user): bool
    {
        return $this->unit_id && $this->unit_id === $user->unit_id && ($user->role === Role::KepalaUnit || $this->created_by === $user->id);
    }

    public static function fromProject(Project $project, User $by, string $name, ?string $description): self
    {
        $tasks = $project->tasks()->with('dependencies')->orderBy('start_date')->orderBy('id')->get();
        $order = $tasks->pluck('id')->flip();

        return self::create(['unit_id' => $project->unit_id, 'created_by' => $by->id, 'name' => $name, 'description' => $description, 'content' => [
            'days' => (int) $project->start_date->diffInDays($project->end_date),
            'tasks' => $tasks->map(fn (Task $t) => [
                'phase' => $t->phase, 'title' => $t->title, 'description' => $t->description,
                'start' => (int) $project->start_date->diffInDays($t->start_date),
                'end' => (int) $project->start_date->diffInDays($t->due_date),
                'after' => $t->dependencies->map(fn (Task $d) => $order[$d->id])->values()->all(),
            ])->all(),
            // Dibulatkan ke bawah, supaya jumlahnya tidak pernah melewati 100%.
            'costs' => $project->budgetItems()->orderBy('id')->pluck('amount', 'category')->map(fn (int $amount) => floor($amount / $project->budget * 1000) / 10)->filter()->all(),
            'risks' => $project->risks()->orderBy('id')->get(['title', 'likelihood', 'impact', 'mitigation'])->toArray(),
        ]]);
    }

    /**
     * Mengisi proyek berjalan yang belum punya tugas. Jadwalnya ditarik atau dimampatkan mengikuti lama proyek,
     * dan semua tugas dipegang manajer dulu. Rincian anggaran dan risiko yang sudah ada tidak diubah.
     */
    public function applyTo(Project $project, User $by): void
    {
        // Persetujuan bisa turun setelah tanggal mulainya, jadi tugas tidak dijadwalkan ke masa lalu.
        $start = today()->between($project->start_date, $project->end_date) ? today() : $project->start_date;
        $scale = $start->diffInDays($project->end_date) / max(1, $this->content['days']);
        $day = fn (int $n) => $start->copy()->addDays((int) round($n * $scale))->min($project->end_date);

        $tasks = array_map(fn (array $t) => $project->tasks()->create([
            'assignee_id' => $project->manager_id, 'phase' => $t['phase'], 'title' => $t['title'], 'description' => $t['description'],
            'start_date' => $day($t['start']), 'due_date' => $day($t['end']), 'status' => TaskStatus::Belum,
        ]), $this->content['tasks']);
        foreach ($this->content['tasks'] as $i => $t) {
            $tasks[$i]->dependencies()->attach(array_map(fn (int $n) => $tasks[$n]->id, $t['after']));
        }
        if (! $project->budgetItems()->exists()) {
            foreach ($this->content['costs'] as $category => $percent) {
                $project->budgetItems()->create(['category' => $category, 'amount' => (int) floor($project->budget * $percent / 100)]);
            }
        }
        if (! $project->risks()->exists()) {
            foreach ($this->content['risks'] as $risk) {
                $project->risks()->create($risk + ['owner_id' => $project->manager_id]);
            }
        }

        $count = count($tasks);
        $project->log($by, 'tugas', "membuat $count tugas dari template $this->name", 'Semua tugas dipegang manajer proyek sampai dibagikan.');
        Notice::send([$project->manager_id], $by, 'tugas', "$count tugas dibuat dari template $this->name", "$project->name. Tentukan penanggung jawab setiap tugas.", "/proyek/$project->id/tugas", $project);
    }
}
