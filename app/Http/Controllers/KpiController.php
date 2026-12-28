<?php

namespace App\Http\Controllers;

use App\Enums\ApprovalStatus;
use App\Enums\ProjectStatus;
use App\Enums\TaskStatus;
use App\Models\Approval;
use App\Models\Project;
use App\Models\Task;
use App\Models\TaskLog;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** Kinerja: hasil dibanding target. Persennya dijumlahkan di layar, supaya mengikuti saringan unit. */
class KpiController extends Controller
{
    private const MONTHS = 6;

    public function __invoke(Request $request): Response
    {
        $visible = Project::visibleTo($request->user());
        $months = collect(range(self::MONTHS - 1, 0))->map(fn (int $n) => today()->startOfMonth()->subMonths($n));

        $projects = (clone $visible)->whereIn('status', [ProjectStatus::Berjalan, ProjectStatus::Selesai])
            ->withHealth()->with('unit')->orderBy('name')->get();
        $finished = TaskLog::finishDates($projects->pluck('tasks')->collapse()->pluck('id')->all());
        // Tugas yang jatuh tempo hari ini baru dihitung bila sudah selesai, karena waktunya belum habis.
        $isDue = fn (Task $t) => $t->planned_due_date->lt(today()) || ($t->planned_due_date->isToday() && $t->status === TaskStatus::Selesai);
        $isOnTime = fn (Task $t) => $t->status === TaskStatus::Selesai && substr($finished[$t->id] ?? $t->updated_at, 0, 10) <= $t->planned_due_date->toDateString();

        $approvals = Approval::whereIn('project_id', (clone $visible)->select('id'))->with('project.unit');
        $row = fn (Approval $a, float $days) => ['unit' => $a->project->unit->name, 'sector' => $a->project->unit->sector, 'projectId' => $a->project_id, 'days' => $days];

        return Inertia::render('kpi', [
            'targets' => config('projectx.kpi'),
            'months' => $months->map->toDateString(),
            'projects' => $projects->map(function (Project $p) use ($months, $isDue, $isOnTime) {
                $due = $p->tasks->filter($isDue)->groupBy(fn (Task $t) => $t->planned_due_date->format('Y-m'));
                $perMonth = $months->map(fn ($month) => $due->get($month->format('Y-m'), collect()));

                return [
                    'id' => $p->id,
                    'name' => $p->name,
                    'unit' => $p->unit->name,
                    'sector' => $p->unit->sector,
                    'status' => $p->status->value,
                    'condition' => $p->condition(),
                    'daysLate' => $p->daysLate(),
                    'done' => $p->done_count,
                    'planned' => $p->planned_count,
                    'budget' => $p->budget,
                    'spent' => $p->spent,
                    'overBudget' => $p->overBudget(),
                    // Per bulan tenggat, urutannya sama dengan months.
                    'due' => $perMonth->map->count(),
                    'onTime' => $perMonth->map(fn ($tasks) => $tasks->filter($isOnTime)->count()),
                ];
            }),
            'decisions' => (clone $approvals)->whereIn('status', [ApprovalStatus::Disetujui, ApprovalStatus::Ditolak])
                // Proyek dari Kepala ICT langsung disetujui, jadi tidak pernah menunggu.
                ->whereColumn('decided_by', '!=', 'requested_by')->where('decided_at', '>=', $months->first())->get()
                ->map(fn (Approval $a) => $row($a, round($a->created_at->diffInDays($a->decided_at), 2))),
            'waiting' => (clone $approvals)->where('status', ApprovalStatus::Menunggu)->get()
                ->map(fn (Approval $a) => $row($a, floor($a->created_at->diffInDays(now())))),
        ]);
    }
}
