<?php

namespace App\Http\Controllers;

use App\Enums\ProjectStatus;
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
use Illuminate\Http\JsonResponse;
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
            ->with(['project', 'assignee', 'dependencies'])->withCount(Task::cardCounts())->withMax(Task::news(), 'created_at')->orderBy('due_date')->get()->groupBy('assignee_id');

        $people = User::with('unit')->whereKey($tasks->keys())
            ->withCount(['tasks as open_count' => fn ($q) => $q->open(), 'tasks as active_count' => fn ($q) => $q->activeThisWeek()])
            ->orderBy('name')->get()
            // Pengguna sendiri lebih dulu, lalu yang bebannya paling berat.
            ->sortByDesc(fn (User $p) => [$p->id === $user->id, $p->active_count])->values();

        // Yang baru diselesaikan sendiri tetap terlihat seminggu, supaya mudah dibuka lagi.
        $lately = fn ($q) => $q->where('status', TaskStatus::Selesai)->where('created_at', '>=', today()->subDays(6));
        $finished = $user->tasks()->where('status', TaskStatus::Selesai)
            ->whereHas('project', fn ($q) => $q->visibleTo($user)->where('status', ProjectStatus::Berjalan))
            ->whereHas('logs', $lately)
            ->with(['project', 'assignee', 'dependencies'])->withCount(Task::cardCounts())->get();
        // Hasil tim yang masih harus diterima atau dikembalikan oleh pengguna ini, yang paling lama menunggu lebih dulu.
        $unchecked = Task::where('status', TaskStatus::Selesai)->whereNull('checked_at')
            ->whereHas('project', fn ($q) => $q->where('manager_id', $user->id)->where('status', ProjectStatus::Berjalan))
            ->with(['project', 'assignee', 'dependencies'])->withCount(Task::cardCounts())->withCount('files')->get();
        // Kolom Selesai di papan: yang selesai seminggu terakhir, ditambah yang masih harus diperiksa pengguna ini.
        $done = Task::where('status', TaskStatus::Selesai)
            ->whereHas('project', fn ($q) => $q->visibleTo($user)->where('status', ProjectStatus::Berjalan))
            ->where(fn ($q) => $q->whereHas('logs', $lately)->orWhereKey($unchecked->modelKeys()))
            ->with(['project', 'assignee', 'dependencies'])->withCount(Task::cardCounts())->get();
        $at = TaskLog::finishDates([...$done->modelKeys(), ...$finished->modelKeys(), ...$unchecked->modelKeys()]);
        $finishedOn = fn (Task $t) => substr($at[$t->id] ?? $t->updated_at, 0, 10);

        return Inertia::render('tasks', [
            'finished' => $finished->map(fn (Task $t) => Present::task($t, $user) + ['at' => $finishedOn($t)])->sortByDesc('at')->values(),
            'unchecked' => $unchecked->map(fn (Task $t) => Present::task($t, $user) + ['at' => $finishedOn($t), 'proof' => $t->files_count])->sortBy('at')->values(),
            'done' => $done->map(fn (Task $t) => Present::task($t, $user) + ['at' => $finishedOn($t)])->sortByDesc('at')->values(),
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

    /** Halaman satu tugas. Permintaan JSON (panel samping di linimasa) mendapat data yang sama. */
    public function show(Request $request, Task $task): Response|JsonResponse
    {
        $project = $task->project;
        Gate::authorize('view', $project);
        $user = $request->user();
        $manage = $user->can('manage', $project);
        $work = $user->can('updateStatus', $task->setRelation('project', $project));
        $project->load(['unit', 'manager', 'members']);
        $tasks = $project->tasks()->with(['assignee', 'dependencies'])->orderBy('start_date')->orderBy('id')->get();

        $data = [
            'task' => Present::task($task->loadCount(Task::cardCounts())->loadMax(Task::news(), 'created_at'), $user) + ['description' => $task->description, 'meeting' => $task->event?->only('id', 'title')],
            'items' => $task->items()->orderBy('id')->get(['id', 'text', 'done']),
            'canEditItems' => $user->can('editItems', $task),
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
            'mentionable' => $project->mentionable()->map(Present::person(...)),
            'documents' => $task->documents()->with('adder')->latest('id')->get()->map(Present::document(...)),
            // Dokumen proyek yang masih bisa dikaitkan dengan tugas ini.
            'available' => $work ? $project->documents()->whereDoesntHave('tasks', fn ($q) => $q->whereKey($task->id))->orderBy('name')->get(['id', 'name']) : [],
            'kinds' => $work ? Document::KINDS : [],
            'phaseTasks' => $tasks->where('phase', $task->phase)->values()->map(fn (Task $t) => Present::task($t->setRelation('project', $project), $user)),
            // Tugas yang ditunggu tugas ini, yang menunggunya, dan perkiraan mundurnya.
            'before' => $task->dependencies->map($link = fn (Task $t) => ['id' => $t->id, 'title' => $t->title, 'done' => $t->status === TaskStatus::Selesai]),
            'after' => $task->dependents->map($link),
            'forecast' => Forecast::of($project->setRelation('tasks', $tasks))['tasks'][$task->id] ?? null,
            'others' => $manage ? $tasks->except($task->id)->values()->map(Present::taskChoice(...)) : [],
            'phases' => $manage ? $tasks->pluck('phase')->unique()->values() : [],
            'canManage' => $manage,
        ];

        return $request->wantsJson() ? response()->json($data) : Inertia::render('task', $data);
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
            $project->log($request->user(), 'tugas', "menambahkan task $task->title", "PIC {$task->assignee->name}, deadline $due");
            if (! $project->isPlanning()) {
                Notice::send([$task->assignee_id], $request->user(), 'tugas', "Task baru: $task->title", "$project->name, deadline $due", $task->url(), $project);
            }
        });

        return back()->with('message', 'Task ditambahkan.');
    }

    /** Untuk formulir Tugas baru yang dibuka dari halaman mana pun. */
    public function choices(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json(Project::where('manager_id', $user->id)->with(['members', 'tasks' => fn ($q) => $q->orderBy('start_date')->orderBy('id')])->orderBy('name')->get()
            ->filter(fn (Project $p) => $user->can('manage', $p) && ! $p->isDraft())
            ->map(fn (Project $p) => [
                'id' => $p->id, 'name' => $p->name, 'start' => $p->start_date->toDateString(), 'end' => $p->end_date->toDateString(),
                'team' => Present::team($p), 'phases' => $p->tasks->pluck('phase')->unique()->values(), 'others' => $p->tasks->map(Present::taskChoice(...)),
            ])->values());
    }

    public function update(Request $request, Task $task): RedirectResponse
    {
        Gate::authorize('manage', $task->project);
        $this->change($request, $task, $this->validated($request, $task->project, $task));

        return back()->with('message', 'Task diperbarui.');
    }

    /** Jadwal yang digeser di linimasa. Aturannya sama dengan formulir. */
    public function reschedule(Request $request, Task $task): RedirectResponse
    {
        Gate::authorize('manage', $task->project);
        $old = ['start_date' => $task->start_date->toDateString(), 'due_date' => $task->due_date->toDateString()];
        $this->change($request, $task, $request->validate(Arr::only(Task::rules($task->project), ['start_date', 'due_date']), Task::MESSAGES));

        return back()->with('message', 'Jadwal task digeser.')->with('undo', ['url' => $task->url().'/jadwal', 'data' => $old]);
    }

    private function change(Request $request, Task $task, array $data): void
    {
        $project = $task->project;
        $assignee = $task->assignee;
        // Riwayat tugas yang sudah selesai tidak boleh berubah.
        if ($task->status === TaskStatus::Selesai && $data['due_date'] !== $task->due_date->toDateString()) {
            throw ValidationException::withMessages(['due_date' => 'Deadline task yang sudah done tidak bisa diubah.']);
        }
        // null berarti formulirnya tidak mengirim ketergantungan, jadi yang sudah ada tidak diubah.
        $before = Arr::pull($data, 'depends_on');
        $relinked = $before !== null && $task->dependencies->pluck('id')->sort()->values()->all() !== collect($before)->map(intval(...))->sort()->values()->all();
        $task->fill($data);
        // Selama rencana disusun, rencananya belum dikunci dan penanggung jawabnya belum dikabari.
        $preparing = $project->isPlanning();
        if ($preparing) {
            $task->plan();
        }
        $date = fn ($value) => $value->translatedFormat('j M Y');
        $changes = array_filter([
            $task->isDirty('assignee_id') ? "PIC $assignee->name menjadi ".User::find($task->assignee_id)->name : null,
            $task->isDirty('start_date') ? "Mulai {$date($task->getOriginal('start_date'))} menjadi {$date($task->start_date)}" : null,
            $task->isDirty('due_date') ? "Deadline {$date($task->getOriginal('due_date'))} menjadi {$date($task->due_date)}" : null,
            $task->isDirty('hours') ? 'Estimasi '.($task->hours ? "$task->hours jam" : 'dikosongkan') : null,
            $task->isDirty('priority') ? 'Priority '.Task::PRIORITIES[$task->priority] : null,
            $relinked ? ($before ? 'Menunggu '.Task::whereKey($before)->orderBy('due_date')->pluck('title')->implode(', ') : 'Tidak lagi menunggu task lain') : null,
        ]);
        DB::transaction(function () use ($project, $task, $assignee, $changes, $before, $request, $preparing) {
            $task->save();
            if ($before !== null) {
                $task->dependencies()->sync($before);
            }
            if ($changes) {
                $task->log($request->user(), 'ubah', implode("\n", $changes));
                $project->log($request->user(), 'tugas', "meng-edit task $task->title", implode("\n", $changes));
            }
            if ($preparing) {
                return;
            }
            if ($task->wasChanged('assignee_id')) {
                Notice::send([$task->assignee_id], $request->user(), 'tugas', "Task baru: $task->title", "$project->name, deadline {$task->due_date->translatedFormat('j M Y')}", $task->url(), $project);
                // Pengingat tenggat dan kabar lama tugas ini bukan urusannya lagi.
                Notice::where('user_id', $assignee->id)->where('url', $task->url())->whereNull('read_at')->update(['read_at' => now()]);
                Notice::send([$assignee->id], $request->user(), 'tugas', "Task di-reassign: $task->title", 'Sekarang dipegang '.User::find($task->assignee_id)->name, $task->url(), $project);
            } elseif ($changes && $task->status !== TaskStatus::Selesai) {
                Notice::send([$task->assignee_id], $request->user(), 'tugas', "Task diubah: $task->title", implode("\n", $changes), $task->url(), $project);
            }
        });
    }

    public function destroy(Request $request, Task $task): RedirectResponse
    {
        $project = $task->project;
        Gate::authorize('manage', $project);
        // Setelah proyek berjalan, menghapusnya akan menyembunyikan keterlambatan atau menghilangkan bukti.
        if (! $project->isPlanning() && ($task->status === TaskStatus::Selesai || $task->planned_due_date->lt(today()) || $task->files()->exists())) {
            throw ValidationException::withMessages(['task' => 'Task yang sudah done, sudah punya evidence, atau sudah overdue dari plan tidak bisa dihapus.']);
        }
        DB::transaction(function () use ($project, $task, $request) {
            Notice::where('url', $task->url())->delete();
            $task->delete();
            $project->log($request->user(), 'tugas', "menghapus task $task->title");
            if (! $project->isPlanning()) {
                Notice::send([$task->assignee_id], $request->user(), 'tugas', "Task dihapus: $task->title", null, $project->tasksUrl(), $project);
            }
        });
        Storage::deleteDirectory($task->fileFolder());

        // Bukan back(): bila dihapus dari halaman tugas itu sendiri, alamatnya sudah tidak ada.
        return redirect($project->tasksUrl())->with('message', 'Task dihapus.');
    }

    /** undo: mengurungkan perubahan yang baru disimpan, jadi alasan pengembalian yang lama tetap berlaku. */
    public function status(Request $request, Task $task): RedirectResponse
    {
        Gate::authorize('updateStatus', $task);
        $data = $request->validate([
            'status' => ['required', Rule::enum(TaskStatus::class)],
            'blocked_reason' => 'required_if:status,terhambat|nullable|string|max:500',
            'undo' => 'boolean',
        ]);
        $by = $request->user();
        $undo = $request->boolean('undo');
        [$from, $reason] = [$task->status, $task->blocked_reason];
        $waits = fn (TaskStatus $status) => in_array($status, [TaskStatus::Berjalan, TaskStatus::Selesai], true) && $task->waitingFor()->isNotEmpty();
        $to = TaskStatus::from($data['status']);
        if ($to !== $from && $waits($to)) {
            throw ValidationException::withMessages(['status' => 'Task ini masih menunggu '.$task->waitingFor()->implode(', ').'.']);
        }
        $task->fill(['status' => $to, 'blocked_reason' => $to === TaskStatus::Terhambat ? $data['blocked_reason'] : null]);
        if (! $task->isDirty()) {
            return back();
        }
        $reopened = $from === TaskStatus::Selesai;
        DB::transaction(function () use ($task, $by, $from, $to, $reopened, $undo) {
            if ($reopened && ! $undo) {
                $task->returned_reason = null;
            }
            // Hasil yang diselesaikan manajer sendiri tidak perlu diperiksanya lagi.
            $task->checked_at = $to === TaskStatus::Selesai && $task->project->isManagedBy($by) ? now() : null;
            $task->save();
            $task->log($by, 'status', $task->blocked_reason, $to);
            $withdrawn = $task->withdrawStatusNotices();
            if ($from === TaskStatus::Terhambat && $to !== $from) {
                $task->closeEscalation();
            }
            if ($reopened) {
                $task->project->log($by, 'tugas', "membuka lagi task $task->title");
                // Manajer yang belum membaca kabar selesainya tidak perlu tahu bahwa tugas ini dibuka lagi.
                Notice::send([$task->assignee_id, ...($withdrawn ? [] : [$task->project->manager_id])], $by, 'tugas', "Task dibuka lagi: $task->title", "Oleh $by->name", $task->url(), $task->project);
                $task->hold($by);
            } elseif ($by->id !== $task->assignee_id) {
                $task->tellAssignee($by, $undo);
            }
            $task->recordStatus($by, $to, $task->blocked_reason);
            if ($to === TaskStatus::Selesai) {
                Notice::where('url', $task->url())->where('kind', 'tenggat')->whereNull('read_at')->update(['read_at' => now()]);
                $proof = $task->files()->count();
                Notice::send([$task->project->manager_id], $by, 'tugas', "Task done: $task->title", "$by->name, ".($proof ? "$proof evidence" : 'belum ada evidence'), $task->url(), $task->project);
                $task->release($by);
            } elseif ($from === TaskStatus::Terhambat && $to !== $from) {
                Notice::send([$task->project->manager_id], $by, 'tugas', "Tidak lagi blocked: $task->title", "Diperbarui $by->name", $task->url(), $task->project);
            }
        });
        $response = back()->with('message', $undo ? 'Perubahan di-undo.' : ($to === TaskStatus::Selesai ? 'Task done.' : 'Status task diperbarui.'));

        // Selesai tanpa bukti tidak ditahan, hanya ditawari mengunggahnya.
        if (! $undo && $to === TaskStatus::Selesai && $by->id === $task->assignee_id && ! $task->files()->exists()) {
            $response->with('proof', $task->url());
        }

        return $undo || $to === $from || $waits($from) ? $response
            : $response->with('undo', ['url' => $task->url().'/status', 'data' => ['status' => $from->value, 'blocked_reason' => $reason, 'undo' => true]]);
    }

    public function check(Request $request, Task $task): RedirectResponse
    {
        Gate::authorize('check', $task);
        DB::transaction(function () use ($task, $request) {
            $task->update(['checked_at' => now()]);
            $task->log($request->user(), 'terima');
            $task->withdrawStatusNotices();
        });

        return back()->with('message', 'Hasil task di-approve.');
    }

    /** Hasil kerja yang belum cukup dikembalikan kepada penanggung jawabnya, dengan alasan. */
    public function sendBack(Request $request, Task $task): RedirectResponse
    {
        $project = $task->project;
        Gate::authorize('sendBack', $task);
        $data = $request->validate(['reason' => 'required|string|max:500'], attributes: ['reason' => 'alasan']);
        $by = $request->user();
        DB::transaction(function () use ($project, $task, $data, $by) {
            $task->update(['status' => TaskStatus::Berjalan, 'returned_reason' => $data['reason']]);
            $task->log($by, 'kembali', $data['reason'], TaskStatus::Berjalan);
            $project->log($by, 'tugas', "meminta revisi task $task->title", $data['reason']);
            $task->withdrawStatusNotices();
            Notice::send([$task->assignee_id], $by, 'tugas', "Task perlu revisi: $task->title", $data['reason'], $task->url(), $project);
            $task->hold($by);
        });

        return back()->with('message', "Task dikembalikan ke {$task->assignee->name} untuk revisi.");
    }

    /** task: tugas yang diubah, null untuk tugas baru. */
    private function validated(Request $request, Project $project, ?Task $task = null): array
    {
        $data = $request->validate(Task::rules($project), Task::MESSAGES);
        // Ketergantungan yang berputar ditolak, karena tidak ada tugas yang bisa dimulai lebih dulu.
        if ($task?->loops($data['depends_on'] ?? [])) {
            throw ValidationException::withMessages(['depends_on' => 'Task yang dipilih sudah menunggu task ini, langsung atau lewat task lain.']);
        }

        return $data;
    }
}
