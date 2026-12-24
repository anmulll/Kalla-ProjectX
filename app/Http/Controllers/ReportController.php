<?php

namespace App\Http\Controllers;

use App\Enums\ApprovalStatus;
use App\Enums\ProjectStatus;
use App\Models\Approval;
use App\Models\Project;
use App\Models\Risk;
use App\Models\Task;
use App\Support\Forecast;
use App\Support\Present;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

/** Halaman yang disusun untuk dicetak atau disimpan sebagai PDF lewat browser. */
class ReportController extends Controller
{
    public function units(Request $request): Response
    {
        $visible = Project::visibleTo($request->user());

        return Inertia::render('report-units', [
            'at' => now()->format('Y-m-d H:i'),
            'projects' => (clone $visible)->where('status', ProjectStatus::Berjalan)
                ->withHealth()->with(['unit', 'manager', 'members'])->orderBy('name')->get()
                ->map(fn (Project $p) => Present::project($p) + [
                    'reasons' => $p->tasks->whereNotNull('blocked_reason')->pluck('blocked_reason')->values(),
                ]),
            'waiting' => self::waiting(Approval::whereIn('project_id', (clone $visible)->select('id'))),
        ]);
    }

    public function project(Request $request, Project $project): Response
    {
        Gate::authorize('view', $project);
        $user = $request->user();
        $project = Project::withHealth()->with(['unit', 'manager', 'members'])->findOrFail($project->id)->loadMissing(['tasks.assignee', 'tasks.dependencies']);
        $meeting = $project->events()->whereNotNull('minutes_at')->latest('starts_at')->first();

        return Inertia::render('report-project', [
            'at' => now()->format('Y-m-d H:i'),
            'project' => Present::project($project) + ['description' => $project->description],
            'tasks' => $project->tasks->map(fn (Task $t) => Present::task($t->setRelation('project', $project), $user)),
            'forecastEnd' => Forecast::of($project)['end'],
            'risks' => $project->risks()->where('status', '!=', 'ditutup')->with('owner')->get()->sortByDesc(fn (Risk $r) => [$r->status === 'terjadi', $r->likelihood * $r->impact])->values()->map(Present::risk(...)),
            'waiting' => self::waiting(Approval::where('project_id', $project->id)),
            'meeting' => $meeting ? ['title' => $meeting->title, 'at' => $meeting->starts_at->format('Y-m-d H:i'), 'decisions' => $meeting->decisionLines()] : null,
            'logs' => $project->logs()->with('user')->latest()->latest('id')->limit(3)->get()->map(Present::log(...)),
        ]);
    }

    private static function waiting(Builder $approvals): Collection
    {
        return $approvals->where('status', ApprovalStatus::Menunggu)->with(['project.unit', 'requester'])->oldest()->get()->map(fn (Approval $a) => [
            'id' => $a->id, 'project' => $a->project->name, 'unit' => $a->project->unit->name, 'sector' => $a->project->unit->sector, 'title' => ucfirst($a->type->label()), 'change' => $a->change() ?? 'Anggaran '.Present::rupiah($a->project->budget),
            'waitingFor' => $a->decidingRole()->label(), 'since' => $a->created_at->toDateString(),
        ]);
    }
}
