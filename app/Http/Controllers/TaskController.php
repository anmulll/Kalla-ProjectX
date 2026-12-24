<?php

namespace App\Http\Controllers;

use App\Enums\TaskStatus;
use App\Models\Document;
use App\Models\Notice;
use App\Models\Project;
use App\Models\Task;
use App\Models\TaskFile;
use App\Models\TaskLog;
use App\Models\User;
use App\Support\Forecast;
use App\Support\Present;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class TaskController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user();
        $tasks = Task::open()->whereHas('project', fn ($q) => $q->visibleTo($user))
            ->with(['project', 'assignee', 'dependencies'])->orderBy('due_date')->get()->groupBy('assignee_id');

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

    public function show(Request $request, Project $project, Task $task): Response
    {
        Gate::authorize('view', $project);
        $user = $request->user();
        $manage = $user->can('manage', $project);
        $work = $user->can('updateStatus', $task->setRelation('project', $project));
        $project->load(['unit', 'manager', 'members']);
        $tasks = $project->tasks()->with(['assignee', 'dependencies'])->orderBy('start_date')->orderBy('id')->get();

        return Inertia::render('task', [
            'task' => Present::task($task, $user) + ['description' => $task->description, 'meeting' => $task->event?->only('id', 'title')],
            'project' => [
                'id' => $project->id, 'name' => $project->name, 'unit' => $project->unit->name, 'manager' => $project->manager->name,
                'start' => $project->start_date->toDateString(), 'end' => $project->end_date->toDateString(), 'team' => Present::team($project),
            ],
            'files' => $task->files()->with('user')->latest('id')->get()->map(fn (TaskFile $f) => [
                'id' => $f->id, 'name' => $f->name, 'mime' => $f->mime, 'size' => $f->size, 'note' => $f->note,
                'user' => $f->user->name, 'at' => $f->created_at->format('Y-m-d H:i'),
                'canDelete' => $user->can('delete', $f->setRelation('task', $task)),
            ]),
            'logs' => $task->logs()->with('user')->latest()->latest('id')->get()->map(fn (TaskLog $l) => [
                'id' => $l->id, 'type' => $l->type, 'status' => $l->status?->value, 'body' => $l->body,
                'user' => $l->user->name, 'at' => $l->created_at->format('Y-m-d H:i'),
            ]),
            'documents' => $task->documents()->with('adder')->latest('id')->get()->map(Present::document(...)),
            // Dokumen proyek yang masih bisa dikaitkan dengan tugas ini.
            'available' => $work ? $project->documents()->whereDoesntHave('tasks', fn ($q) => $q->whereKey($task->id))->orderBy('name')->get(['id', 'name']) : [],
            'kinds' => $work ? Document::KINDS : [],
            'phaseTasks' => $tasks->where('phase', $task->phase)->values()->map(fn (Task $t) => Present::task($t->setRelation('project', $project), $user)),
            // Tugas yang ditunggu tugas ini, yang menunggunya, dan perkiraan mundurnya.
            'before' => $task->dependencies->map($link = fn (Task $t) => ['id' => $t->id, 'title' => $t->title, 'done' => $t->status === TaskStatus::Selesai]),
            'after' => $task->dependents->map($link),
            'forecast' => Forecast::of($project->setRelation('tasks', $tasks))['tasks'][$task->id] ?? null,
            'others' => $manage ? $tasks->except($task->id)->values()->map->only('id', 'title', 'phase') : [],
            'phases' => $manage ? $tasks->pluck('phase')->unique()->values() : [],
            'canManage' => $manage,
        ]);
    }

    public function store(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('manage', $project);
        // Tugas dari keputusan meeting mengingat meeting dan keputusan asalnya.
        $data = $this->validated($request, $project) + $request->validate([
            'event_id' => ['nullable', Rule::exists('events', 'id')->where('project_id', $project->id)->whereNotNull('minutes_at')],
            'decision' => 'nullable|string|max:255',
        ]);
        $before = Arr::pull($data, 'depends_on') ?? [];
        DB::transaction(function () use ($project, $data, $before, $request) {
            $task = $project->tasks()->create($data + ['status' => TaskStatus::Belum]);
            $task->dependencies()->attach($before);
            $due = $task->due_date->translatedFormat('j M Y');
            $project->log($request->user(), 'tugas', "menambahkan tugas $task->title", "Penanggung jawab {$task->assignee->name}, tenggat $due");
            Notice::send([$task->assignee_id], $request->user(), 'tugas', "Tugas baru: $task->title", "$project->name, tenggat $due", $task->url(), $project);
        });

        return back()->with('message', 'Tugas ditambahkan.');
    }

    public function update(Request $request, Project $project, Task $task): RedirectResponse
    {
        Gate::authorize('manage', $project);
        $assignee = $task->assignee->name;
        $data = $this->validated($request, $project, $task);
        // null berarti formulirnya tidak mengirim ketergantungan, jadi yang sudah ada tidak diubah.
        $before = Arr::pull($data, 'depends_on');
        $relinked = $before !== null && $task->dependencies->pluck('id')->sort()->values()->all() !== collect($before)->map(intval(...))->sort()->values()->all();
        $task->fill($data);
        $date = fn ($value) => $value->translatedFormat('j M Y');
        $changes = array_filter([
            $task->isDirty('assignee_id') ? "Penanggung jawab $assignee menjadi ".User::find($task->assignee_id)->name : null,
            $task->isDirty('start_date') ? "Mulai {$date($task->getOriginal('start_date'))} menjadi {$date($task->start_date)}" : null,
            $task->isDirty('due_date') ? "Tenggat {$date($task->getOriginal('due_date'))} menjadi {$date($task->due_date)}" : null,
            $relinked ? ($before ? 'Menunggu '.Task::whereKey($before)->orderBy('due_date')->pluck('title')->implode(', ') : 'Tidak lagi menunggu tugas lain') : null,
        ]);
        DB::transaction(function () use ($project, $task, $changes, $before, $request) {
            $task->save();
            if ($before !== null) {
                $task->dependencies()->sync($before);
            }
            if ($changes) {
                $task->log($request->user(), 'ubah', implode("\n", $changes));
                $project->log($request->user(), 'tugas', "mengubah tugas $task->title", implode("\n", $changes));
            }
            if ($task->wasChanged('assignee_id')) {
                Notice::send([$task->assignee_id], $request->user(), 'tugas', "Tugas baru: $task->title", "$project->name, tenggat {$task->due_date->translatedFormat('j M Y')}", $task->url(), $project);
            }
        });

        return back()->with('message', 'Tugas diperbarui.');
    }

    public function destroy(Request $request, Project $project, Task $task): RedirectResponse
    {
        Gate::authorize('manage', $project);
        DB::transaction(function () use ($project, $task, $request) {
            Notice::where('url', $task->url())->delete();
            $task->delete();
            $project->log($request->user(), 'tugas', "menghapus tugas $task->title");
        });
        Storage::deleteDirectory($task->fileFolder());

        // Bukan back(): bila dihapus dari halaman tugas itu sendiri, alamatnya sudah tidak ada.
        return redirect("/proyek/{$project->id}/tugas")->with('message', 'Tugas dihapus.');
    }

    public function status(Request $request, Project $project, Task $task): RedirectResponse
    {
        Gate::authorize('updateStatus', $task);
        $data = $request->validate([
            'status' => ['required', Rule::enum(TaskStatus::class)],
            'blocked_reason' => 'required_if:status,terhambat|nullable|string|max:500',
        ]);
        if (in_array($data['status'], [TaskStatus::Berjalan->value, TaskStatus::Selesai->value], true) && $data['status'] !== $task->status->value && $task->waitingFor()->isNotEmpty()) {
            throw ValidationException::withMessages(['status' => 'Tugas ini masih menunggu '.$task->waitingFor()->implode(', ').'.']);
        }
        $task->fill([
            'status' => $data['status'],
            'blocked_reason' => $data['status'] === TaskStatus::Terhambat->value ? $data['blocked_reason'] : null,
        ]);
        if ($task->isDirty()) {
            $reopened = $task->getOriginal('status') === TaskStatus::Selesai;
            DB::transaction(function () use ($task, $request, $reopened) {
                $task->save();
                $task->log($request->user(), 'status', $task->blocked_reason, $task->status);
                if ($reopened) {
                    $task->project->log($request->user(), 'tugas', "membuka lagi tugas $task->title");
                }
                $task->recordStatus($request->user(), $task->status, $task->blocked_reason);
                if ($task->status === TaskStatus::Selesai) {
                    $this->release($task, $request->user());
                }
            });
        }

        return back()->with('message', 'Status tugas diperbarui.');
    }

    /** Memberi tahu penanggung jawab tugas berikutnya yang sekarang tidak menunggu apa pun lagi. */
    private function release(Task $done, User $by): void
    {
        foreach ($done->dependents()->where('status', TaskStatus::Belum)->with('dependencies')->get() as $next) {
            if ($next->waitingFor()->isEmpty()) {
                Notice::send([$next->assignee_id], $by, 'tugas', "Tugas bisa dimulai: $next->title", "$done->title sudah selesai", $next->url(), $done->project);
            }
        }
    }

    /** Ketergantungan yang berputar ditolak, karena tidak ada tugas yang bisa dimulai lebih dulu. */
    private static function rejectLoop(Project $project, Task $task, array $before): void
    {
        $links = DB::table('task_dependencies')->whereIn('task_id', $project->tasks()->select('id'))->get()->groupBy('task_id')->map->pluck('depends_on_id');
        $queue = array_map(intval(...), $before);
        $seen = [];
        while ($queue) {
            $id = array_pop($queue);
            if ($id === $task->id) {
                throw ValidationException::withMessages(['depends_on' => 'Tugas yang dipilih sudah menunggu tugas ini, langsung atau lewat tugas lain.']);
            }
            if (! isset($seen[$id])) {
                $seen[$id] = true;
                array_push($queue, ...($links[$id] ?? []));
            }
        }
    }

    /** task: tugas yang diubah, null untuk tugas baru. */
    private function validated(Request $request, Project $project, ?Task $task = null): array
    {
        $data = $request->validate([
            'depends_on' => 'array',
            'depends_on.*' => ['integer', 'distinct', Rule::exists('tasks', 'id')->where('project_id', $project->id)],
            'phase' => 'required|string|max:60',
            'title' => 'required|string|max:255',
            'description' => 'nullable|string|max:3000',
            'assignee_id' => ['required', Rule::exists('project_member', 'user_id')->where('project_id', $project->id)],
            'start_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:'.$project->start_date->toDateString()],
            'due_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:start_date', 'before_or_equal:'.$project->end_date->toDateString()],
        ], [
            'start_date.after_or_equal' => 'Tanggal mulai tidak boleh sebelum proyek dimulai.',
            'due_date.before_or_equal' => 'Tenggat melewati tenggat proyek. Ajukan perubahan jadwal lebih dulu.',
        ]);
        if ($task) {
            self::rejectLoop($project, $task, $data['depends_on'] ?? []);
        }

        return $data;
    }
}
