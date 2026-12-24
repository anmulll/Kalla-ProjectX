<?php

namespace App\Support;

use App\Enums\ProjectStatus;
use App\Enums\TaskStatus;
use App\Models\Project;
use App\Models\Task;

/** Perkiraan jadwal dari keadaan hari ini: tugas yang belum mulai paling cepat dimulai setelah semua tugas yang ditunggunya selesai. */
class Forecast
{
    /**
     * Butuh relasi tasks.dependencies.
     *
     * @return array{tasks: array<int, array{days: int, due: string, cause: string}>, end: ?string} tasks: hanya yang mundur karena tugas lain. end: hanya bila perkiraan selesainya lewat tenggat proyek.
     */
    public static function of(Project $project): array
    {
        if ($project->status !== ProjectStatus::Berjalan) {
            return ['tasks' => [], 'end' => null];
        }
        $tasks = $project->tasks->keyBy('id');
        $known = [];
        $finish = function (Task $task) use (&$finish, &$known, $tasks): array {
            if (isset($known[$task->id])) {
                return $known[$task->id];
            }
            // Diisi lebih dulu, supaya data yang saling menunggu tidak berputar tanpa akhir.
            $known[$task->id] = ['due' => $task->due_date->copy()->max(today()), 'cause' => null];
            if ($task->status === TaskStatus::Belum) {
                $start = $task->start_date->copy()->max(today());
                $cause = null;
                foreach ($task->dependencies->where('status', '!=', TaskStatus::Selesai) as $before) {
                    $end = $finish($tasks[$before->id])['due'];
                    if ($end->gt($task->start_date) && $end->gte($start)) {
                        [$start, $cause] = [$end, $before->title];
                    }
                }
                $known[$task->id] = ['due' => $task->due_date->copy()->addDays((int) $task->start_date->diffInDays($start)), 'cause' => $cause];
            }

            return $known[$task->id];
        };

        $open = $tasks->where('status', '!=', TaskStatus::Selesai)->map($finish);
        $end = $open->max('due');

        return [
            'tasks' => $open->whereNotNull('cause')->map(fn (array $f, int $id) => [
                'days' => (int) $tasks[$id]->due_date->diffInDays($f['due']), 'due' => $f['due']->toDateString(), 'cause' => $f['cause'],
            ])->all(),
            'end' => $end?->gt($project->end_date->copy()->max(today())) ? $end->toDateString() : null,
        ];
    }
}
