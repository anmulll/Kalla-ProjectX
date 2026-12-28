<?php

namespace App\Http\Controllers;

use App\Enums\ApprovalStatus;
use App\Enums\ProjectStatus;
use App\Enums\TaskStatus;
use App\Models\Approval;
use App\Models\CalendarEvent;
use App\Models\Expense;
use App\Models\Project;
use App\Models\Task;
use App\Models\TaskLog;
use App\Models\User;
use App\Support\Present;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $user = $request->user();
        $visible = Project::visibleTo($user);
        $projects = (clone $visible)->where('status', ProjectStatus::Berjalan)
            ->withHealth()->with(['unit', 'manager', 'members'])->orderBy('start_date')->get();
        $running = $projects->modelKeys();

        $monday = today()->startOfWeek();
        $active = Task::activeThisWeek()->whereIn('project_id', $running)->get(['assignee_id', 'project_id'])->groupBy('assignee_id');

        // Sparkline: lima titik mingguan (30 hari terakhir), per proyek supaya saringan unit ikut berlaku.
        $days = collect(range(4, 0))->map(fn (int $n) => today()->subWeeks($n)->toDateString());
        $finished = Task::whereIn('project_id', $running)->where('status', TaskStatus::Selesai)->get(['id', 'project_id', 'updated_at']);
        $closed = TaskLog::finishDates($finished->modelKeys());
        $expenses = Expense::whereIn('project_id', $running)->get(['project_id', 'spent_on', 'amount']);
        $history = $projects->mapWithKeys(fn (Project $p) => [$p->id => [
            'done' => $days->map(fn (string $day) => $finished->where('project_id', $p->id)->filter(fn (Task $t) => substr($closed[$t->id] ?? $t->updated_at, 0, 10) <= $day)->count()),
            'spent' => $days->map(fn (string $day) => (int) $expenses->where('project_id', $p->id)->filter(fn (Expense $e) => $e->spent_on->toDateString() <= $day)->sum('amount')),
        ]]);

        return Inertia::render('dashboard', [
            'history' => $history,
            'projects' => $projects->map(Present::project(...)),
            // Grafik mingguan: tiga minggu lalu sampai enam minggu ke depan. Di luar itu hanya tugas yang bermasalah.
            'weeks' => collect(range(-3, 6))->map(fn (int $n) => $monday->copy()->addWeeks($n)->toDateString()),
            // Tenggat rencana, sama dengan ukuran keterlambatan proyeknya.
            'tasks' => Task::whereIn('project_id', $running)
                ->where(fn ($q) => $q
                    ->whereBetween('planned_due_date', [$monday->copy()->subWeeks(3), $monday->copy()->addWeeks(6)->endOfWeek()])
                    ->orWhere('status', TaskStatus::Terhambat)
                    ->orWhere(fn ($late) => $late->where('status', '!=', TaskStatus::Selesai)->where('planned_due_date', '<', today())))
                ->with('assignee')->orderBy('planned_due_date')->orderBy('id')->get()
                ->map(fn (Task $t) => [
                    'id' => $t->id,
                    'projectId' => $t->project_id,
                    'title' => $t->title,
                    'assigneeId' => $t->assignee_id,
                    'assignee' => $t->assignee->name,
                    'due' => $t->planned_due_date->toDateString(),
                    'status' => $t->status->value,
                    'reason' => $t->blocked_reason,
                ]),
            'overload' => Task::OVERLOAD,
            // Jumlahnya mencakup proyek yang tidak terlihat, sama seperti di layar Tugas, supaya beban terbaca benar.
            'people' => User::with('unit')->whereKey($active->keys())
                ->withCount(['tasks as active_count' => fn ($q) => $q->activeThisWeek()])
                ->orderByDesc('active_count')->orderBy('name')->get()
                ->map(fn (User $p) => [
                    'id' => $p->id,
                    'name' => $p->name,
                    'unit' => $p->unit?->name,
                    'active' => $p->active_count,
                    'projectIds' => $active[$p->id]->pluck('project_id')->unique()->values(),
                ]),
            'events' => CalendarEvent::visibleTo($user)->where('ends_at', '>=', now())->where('starts_at', '<', today()->addDays(5))
                ->with(['project', 'creator', 'attendees'])->orderBy('starts_at')->get()
                ->map(fn (CalendarEvent $e) => Present::event($e, $user)),
            'waiting' => Approval::where('status', ApprovalStatus::Menunggu)
                ->whereIn('project_id', (clone $visible)->select('id'))->with('project.unit')->get()
                ->map(fn (Approval $a) => [
                    'type' => $a->type->value,
                    'unit' => $a->project->unit->name,
                    'sector' => $a->project->unit->sector,
                    'budget' => $a->project->budget,
                    'canDecide' => $user->can('decide', $a),
                ]),
        ]);
    }
}
