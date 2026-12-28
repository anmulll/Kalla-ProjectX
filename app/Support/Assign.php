<?php

namespace App\Support;

use App\Enums\TaskStatus;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use Illuminate\Support\Collection;

/** Usulan pembagian tugas: peran di tim yang cocok dulu, lalu yang bebannya paling ringan di rentang tugas itu. */
class Assign
{
    public static function apply(Project $project): int
    {
        $members = self::candidates($project);
        $tasks = $project->tasks()->where('status', TaskStatus::Belum)->orderBy('start_date')->orderBy('id')->get();
        $busy = self::busy($members, $tasks->pluck('id'));

        foreach ($tasks as $task) {
            $best = $members->sortBy(fn (User $u) => [self::fits($u, $task) ? 0 : 1, self::load($busy, $u->id, $task), $u->id])->first();
            $task->update(['assignee_id' => $best->id]);
            $busy->push($task);
        }

        return $tasks->count();
    }

    /** @return array<int, array{fits: bool, others: int}> Alasan di balik penanggung jawab setiap tugas sekarang. */
    public static function reasons(Project $project): array
    {
        $members = $project->members()->get();
        $tasks = $project->tasks()->get();
        $busy = self::busy($members, $tasks->pluck('id'))->concat($tasks);

        return $tasks->mapWithKeys(fn (Task $t) => [$t->id => [
            'fits' => ($m = $members->find($t->assignee_id)) !== null && self::fits($m, $t),
            'others' => self::load($busy->where('id', '!=', $t->id), $t->assignee_id, $t),
        ]])->all();
    }

    /** Manajer hanya kebagian bila tidak ada anggota lain. */
    private static function candidates(Project $project): Collection
    {
        $members = $project->members()->whereNull('disabled_at')->get();
        $others = $members->where('id', '!=', $project->manager_id);

        return $others->isNotEmpty() ? $others->values() : $members;
    }

    private static function fits(User $user, Task $task): bool
    {
        $text = mb_strtolower("$task->phase $task->title $task->description");

        return collect(preg_split('/\W+/u', mb_strtolower((string) $user->pivot?->duty)))
            ->contains(fn (string $word) => mb_strlen($word) >= 4 && $word !== 'sistem' && str_contains($text, $word));
    }

    /** Tugas terbuka di proyek lain yang sudah dipegang para calon. */
    private static function busy(Collection $members, Collection $except): Collection
    {
        return Task::whereIn('assignee_id', $members->pluck('id'))->whereNotIn('id', $except)->where('status', '!=', TaskStatus::Selesai)->get()->toBase();
    }

    private static function load(Collection $busy, int $user, Task $task): int
    {
        return $busy->filter(fn (Task $t) => $t->assignee_id === $user && $t->start_date <= $task->due_date && $t->due_date >= $task->start_date)->count();
    }
}
