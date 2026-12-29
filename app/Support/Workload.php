<?php

namespace App\Support;

use App\Enums\TaskStatus;
use App\Models\Task;
use App\Models\User;
use Illuminate\Support\Collection;

/** Beban kerja per orang per hari kerja, dari perkiraan jam tugasnya. */
class Workload
{
    /** Senin sampai Jumat, kecuali libur nasional di config/holidays.php. */
    public static function isWorkday(\DateTimeInterface $day): bool
    {
        return $day->format('N') < 6 && config('holidays.'.$day->format('Y-m-d')) === null;
    }

    /**
     * Hari kerja mulai hari ini.
     *
     * @return Collection<int, string>
     */
    public static function days(int $count): Collection
    {
        $days = collect();
        for ($day = today(); $days->count() < $count; $day = $day->copy()->addDay()) {
            if (self::isWorkday($day)) {
                $days->push($day->toDateString());
            }
        }

        return $days;
    }

    /**
     * Jam tugas ini di tiap hari dalam $days: perkiraannya dibagi rata ke hari kerjanya. Tugas lewat tenggat memakan jatah satu hari, di hari kerja pertama.
     *
     * @return array<string, float>
     */
    public static function spread(Task $task, Collection $days): array
    {
        if ($task->status === TaskStatus::Selesai || ! $task->hours) {
            return [];
        }
        // Tugas yang seluruhnya jatuh di hari libur dikerjakan di hari kerja berikutnya.
        for ($from = $task->start_date->copy(); ! self::isWorkday($from); $from->addDay());
        $to = $task->due_date->max($from);
        $perDay = $task->hours / $from->diffInDaysFiltered(self::isWorkday(...), $to->copy()->addDay());
        if ($to->toDateString() < $days->first()) {
            return [$days->first() => $perDay];
        }

        return $days->filter(fn (string $d) => $d >= $from->toDateString() && $d <= $to->toDateString())->mapWithKeys(fn (string $d) => [$d => $perDay])->all();
    }

    /**
     * Jam per hari tiap orang dari semua proyek berjalan, untuk pengingat.
     *
     * @return array<int, array<string, float>>
     */
    public static function hours(Collection $people, Collection $days): array
    {
        $total = [];
        foreach (Task::open()->whereIn('assignee_id', $people->modelKeys())->whereNotNull('hours')->get() as $task) {
            foreach (self::spread($task, $days) as $day => $h) {
                $total[$task->assignee_id][$day] = ($total[$task->assignee_id][$day] ?? 0) + $h;
            }
        }

        return $total;
    }

    /**
     * Beban tiap orang. Jamnya mencakup semua proyek berjalan, tetapi judul tugas hanya dari proyek yang boleh dilihat $viewer.
     *
     * @param  Collection<int, User>  $people
     */
    public static function of(Collection $people, User $viewer, Collection $days): Collection
    {
        $tasks = Task::open()->whereIn('assignee_id', $people->modelKeys())
            ->with(['project.members', 'assignee', 'dependencies'])->withCount(Task::cardCounts())->withMax(Task::news(), 'created_at')->orderBy('start_date')->orderBy('id')->get();
        $seen = Task::whereKey($tasks->modelKeys())->whereHas('project', fn ($q) => $q->visibleTo($viewer))->pluck('id')->flip();
        $tasks = $tasks->groupBy('assignee_id');

        return $people->map(function (User $p) use ($tasks, $seen, $viewer, $days) {
            $own = $tasks[$p->id] ?? collect();
            $booked = array_fill_keys($days->all(), 0.0);
            $rows = [];
            foreach ($own as $task) {
                $hours = self::spread($task, $days);
                foreach ($hours as $day => $h) {
                    $booked[$day] += $h;
                }
                if (isset($seen[$task->id])) {
                    $rows[] = Present::task($task, $viewer) + [
                        'load' => (object) array_map(fn (float $h) => round($h, 1), $hours),
                        // Batas menggeser jadwalnya.
                        'from' => $task->project->start_date->toDateString(), 'to' => $task->project->end_date->toDateString(),
                    ];
                }
            }

            return [
                'id' => $p->id,
                'name' => $p->name,
                'role' => $p->role->label(),
                'weekly' => $p->weekly_hours,
                'booked' => array_map(fn (float $h) => round($h, 1), array_values($booked)),
                'open' => $own->count(),
                'hidden' => $own->count() - count($rows),
                // Tidak ikut terhitung di jamnya, jadi harus dikatakan.
                'unestimated' => $own->whereNull('hours')->count(),
                'tasks' => $rows,
            ];
        })->values();
    }
}
