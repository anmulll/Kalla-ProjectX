<?php

namespace App\Support;

use App\Enums\ProjectStatus;
use App\Enums\TaskStatus;
use App\Models\Project;
use App\Models\Task;
use App\Models\TaskLog;
use Illuminate\Support\Carbon;

/** Kurva-S: persen tugas menurut jadwal, persen tugas yang selesai, dan persen anggaran terpakai dari waktu ke waktu. */
class Curve
{
    /** Titiknya mingguan, dan lebih jarang untuk proyek panjang supaya jumlahnya tetap terbaca. */
    private const POINTS = 30;

    /**
     * Rencananya mengikuti tenggat tugas yang berlaku sekarang. Angka hari ini sama dengan angka di kartu Tugas selesai dan Anggaran.
     *
     * @return list<array{date: string, plan: int, done: ?int, spent: ?int}> done dan spent null untuk hari yang belum tiba.
     */
    public static function of(Project $project): array
    {
        $total = $project->tasks->count();
        if (! $total) {
            return [];
        }
        $closed = TaskLog::whereIn('task_id', $project->tasks->modelKeys())->where('status', TaskStatus::Selesai)
            ->selectRaw('task_id, MAX(created_at) as at')->groupBy('task_id')->pluck('at', 'task_id');
        $due = $project->tasks->map(fn (Task $t) => $t->due_date->toDateString());
        $done = $project->tasks->where('status', TaskStatus::Selesai)->map(fn (Task $t) => substr($closed[$t->id] ?? $t->updated_at, 0, 10));
        $expenses = $project->expenses()->get(['spent_on', 'amount'])->map(fn ($e) => [$e->spent_on->toDateString(), $e->amount]);

        $today = today()->toDateString();
        $first = $project->start_date;
        $last = Carbon::parse(collect([...$done, $project->end_date->toDateString()])->max());
        if (in_array($project->status, [ProjectStatus::Berjalan, ProjectStatus::Ditunda], true)) {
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
        $until = fn ($list, string $day) => $list->filter(fn (string $d) => $d <= $day)->count();

        return $dates->unique()->sort()->values()->map(fn (string $day) => [
            'date' => $day,
            'plan' => (int) floor($until($due, $day) / $total * 100),
            'done' => $day > $today ? null : (int) floor($until($done, $day) / $total * 100),
            'spent' => $day > $today ? null : (int) round($expenses->filter(fn ($e) => $e[0] <= $day)->sum(1) / $project->budget * 100),
        ])->all();
    }
}
