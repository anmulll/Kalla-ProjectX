<?php

namespace App\Http\Controllers;

use App\Enums\TaskStatus;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use App\Support\Present;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class TaskController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user();
        $tasks = Task::open()->whereHas('project', fn ($q) => $q->visibleTo($user))
            ->with(['project', 'assignee'])->orderBy('due_date')->get()->groupBy('assignee_id');

        $people = User::with('unit')->whereKey($tasks->keys())
            ->withCount(['tasks as open_count' => fn ($q) => $q->open(), 'tasks as active_count' => fn ($q) => $q->activeThisWeek()])
            ->orderBy('name')->get()
            // Pengguna sendiri lebih dulu, lalu yang bebannya paling berat.
            ->sortByDesc(fn (User $p) => [$p->id === $user->id, $p->active_count])->values();

        return Inertia::render('tasks', [
            'overload' => Task::OVERLOAD,
            'people' => $people->map(fn (User $p) => Present::person($p) + [
                'unit' => $p->unit?->name,
                'sector' => $p->unit?->sector,
                'active' => $p->active_count,
                'hidden' => $p->open_count - $tasks[$p->id]->count(),
                'tasks' => $tasks[$p->id]->map(fn (Task $t) => Present::task($t, $user)),
            ]),
        ]);
    }

    public function store(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('manage', $project);
        $project->tasks()->create($this->validated($request, $project) + ['status' => TaskStatus::Belum]);

        return back()->with('message', 'Tugas ditambahkan.');
    }

    public function update(Request $request, Project $project, Task $task): RedirectResponse
    {
        Gate::authorize('manage', $project);
        $task->update($this->validated($request, $project));

        return back()->with('message', 'Tugas diperbarui.');
    }

    public function destroy(Project $project, Task $task): RedirectResponse
    {
        Gate::authorize('manage', $project);
        $task->delete();

        return back()->with('message', 'Tugas dihapus.');
    }

    public function status(Request $request, Project $project, Task $task): RedirectResponse
    {
        Gate::authorize('updateStatus', $task);
        $data = $request->validate([
            'status' => ['required', Rule::enum(TaskStatus::class)],
            'blocked_reason' => 'required_if:status,terhambat|nullable|string|max:500',
        ]);
        $task->update([
            'status' => $data['status'],
            'blocked_reason' => $data['status'] === TaskStatus::Terhambat->value ? $data['blocked_reason'] : null,
        ]);

        return back()->with('message', 'Status tugas diperbarui.');
    }

    private function validated(Request $request, Project $project): array
    {
        return $request->validate([
            'phase' => 'required|string|max:60',
            'title' => 'required|string|max:255',
            'assignee_id' => ['required', Rule::exists('project_member', 'user_id')->where('project_id', $project->id)],
            'start_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:'.$project->start_date->toDateString()],
            'due_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:start_date', 'before_or_equal:'.$project->end_date->toDateString()],
        ], [
            'start_date.after_or_equal' => 'Tanggal mulai tidak boleh sebelum proyek dimulai.',
            'due_date.before_or_equal' => 'Tenggat melewati tenggat proyek. Ajukan perubahan jadwal lebih dulu.',
        ]);
    }
}
