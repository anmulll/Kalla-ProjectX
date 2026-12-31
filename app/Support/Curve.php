<?php

namespace App\Support;

use App\Enums\ProjectStatus;
use App\Enums\TaskStatus;
use App\Models\Project;
use App\Models\Task;
use App\Models\TaskLog;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/** Kurva-S: persen pekerjaan menurut rencana, persen pekerjaan yang selesai, dan persen anggaran terpakai dari waktu ke waktu. */
class Curve
{
    /** Titiknya mingguan, dan lebih jarang untuk proyek panjang supaya jumlahnya tetap terbaca. */
    private const POINTS = 30;

    /**
     * Tiap tugas dihitung menurut bobotnya, dan rencananya mengikuti tenggat rencana. Angka hari ini sama dengan Project::work() dan kartu Anggaran.
     *
     * @return list<array{date: string, plan: int, done: ?int, spent: ?int}> done dan spent null untuk hari yang belum tiba.
     */
    public static function of(Project $project): array
    {
        $expenses = $project->expenses()->get(['spent_on', 'amount'])->map(fn ($e) => [$e->spent_on->toDateString(), $e->amount]);

        return self::points(collect([$project]), TaskLog::finishDates($project->tasks->modelKeys()), $expenses);
    }

    /**
     * Kurva Dashboard: semua proyek digabung (bila lebih dari satu) lalu tiap proyek, tanpa anggaran.
     *
     * @param  Collection<int, Project>  $projects  dengan relasi tasks
     * @return list<array{id: int, name: string, points: list<array>}>
     */
    public static function progress(Collection $projects): array
    {
        $closed = TaskLog::finishDates($projects->flatMap->tasks->pluck('id')->all());
        $line = fn (int $id, string $name, Collection $of) => ['id' => $id, 'name' => $name, 'points' => self::points($of, $closed)];
        $lines = $projects->map(fn (Project $p) => $line($p->id, $p->name, collect([$p])));
        if ($projects->count() > 1) {
            $lines->prepend($line(0, 'Semua project', $projects));
        }

        return $lines->filter(fn (array $l) => $l['points'])->values()->all();
    }

    /** expenses null: anggaran tidak dihitung. */
    private static function points(Collection $projects, Collection $closed, ?Collection $expenses = null): array
    {
        $tasks = $projects->flatMap->tasks;
        $total = $tasks->sum('weight');
        if (! $total) {
            return [];
        }
        $due = $tasks->map(fn (Task $t) => [$t->planned_due_date->toDateString(), $t->weight]);
        $done = $tasks->where('status', TaskStatus::Selesai)->map(fn (Task $t) => [substr($closed[$t->id] ?? $t->updated_at, 0, 10), $t->weight]);
        $budget = max(1, $projects->sum('budget'));

        $today = today()->toDateString();
        $first = $projects->min('start_date');
        $last = Carbon::parse(collect([...$done->pluck(0), $projects->max('end_date')->toDateString()])->max());
        if ($projects->contains(fn (Project $p) => in_array($p->status, [ProjectStatus::Berjalan, ProjectStatus::Ditunda], true))) {
            $last = $last->max(today());
        }
        $step = max(7, (int) ceil($first->diffInDays($last) / self::POINTS));
        $dates = collect([$last->toDateString()]);
        for ($day = $first->copy(); $day->lt($last); $day->addDays($step)) {
            $dates->push($day->toDateString());
        }
        if ($today >= $first->toDateString() && $today <= $last->toDateString()) {
            $dates->push($today);
        }

        // Tanggal Y-m-d bisa dibandingkan langsung sebagai teks.
        $until = fn ($list, string $day) => $list->filter(fn (array $row) => $row[0] <= $day)->sum(1);

        return $dates->unique()->sort()->values()->map(fn (string $day) => [
            'date' => $day,
            'plan' => (int) floor($until($due, $day) / $total * 100),
            'done' => $day > $today ? null : (int) floor($until($done, $day) / $total * 100),
            'spent' => $expenses === null || $day > $today ? null : (int) round($until($expenses, $day) / $budget * 100),
        ])->all();
    }
}
