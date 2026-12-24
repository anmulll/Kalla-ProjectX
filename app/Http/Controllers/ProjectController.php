<?php

namespace App\Http\Controllers;

use App\Enums\ApprovalStatus;
use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\CalendarEvent;
use App\Models\Document;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use App\Support\Present;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class ProjectController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user();

        $projects = Project::visibleTo($user)->withHealth()->with(['unit', 'manager', 'members'])
            ->withCount(['approvals as waiting_count' => fn ($q) => $q->where('status', ApprovalStatus::Menunggu)])
            ->orderBy('name')->get()->loadMissing('tasks.assignee');
        $meetings = CalendarEvent::visibleTo($user)->whereIn('project_id', $projects->modelKeys())
            ->where('type', 'meeting')->where('ends_at', '>=', now())->orderBy('starts_at')->get()
            ->unique('project_id')->keyBy('project_id');

        return Inertia::render('projects', [
            'projects' => $projects->map(fn (Project $p) => Present::project($p) + [
                'description' => $p->description,
                // Tiga tugas terbuka dengan tenggat terdekat, yang sudah lewat lebih dulu.
                'next' => $p->tasks->where('status', '!=', TaskStatus::Selesai)->sortBy('due_date')->take(3)->values()
                    ->map(fn (Task $t) => Present::task($t->setRelation('project', $p), $user)),
                'meeting' => $meetings->get($p->id)?->starts_at->format('Y-m-d H:i'),
                'waiting' => $p->waiting_count,
            ]),
            'managers' => $user->role === Role::KepalaUnit
                ? User::where('role', Role::Manajer)->where('unit_id', $user->unit_id)->orderBy('name')->get()->map(Present::person(...))
                : [],
        ]);
    }

    public function show(Request $request, Project $project, ?string $section = null): Response
    {
        Gate::authorize('view', $project);
        $user = $request->user();
        $manage = $user->can('manage', $project);
        $schedule = $user->can('addEvent', $project);
        $project = Project::withHealth()->with(['unit', 'manager', 'members', 'documents.adder', 'feedback.author'])->findOrFail($project->id);

        $tasks = $project->tasks->load('assignee')->each(fn (Task $t) => $t->setRelation('project', $project));

        return Inertia::render($section ? 'project-section' : 'project', [
            'section' => $section,
            'project' => Present::project($project) + ['description' => $project->description, 'managerId' => $project->manager_id],
            'tasks' => $tasks->map(fn (Task $t) => Present::task($t, $user)),
            'documents' => $project->documents->sortByDesc('id')->values()->map(fn (Document $d) => [
                'id' => $d->id, 'name' => $d->name, 'kind' => $d->kind, 'url' => $d->url,
                'adder' => $d->adder->name, 'at' => $d->created_at->format('Y-m-d H:i'),
            ]),
            'feedback' => $project->feedback->sortByDesc('id')->values()->map(fn ($f) => [
                'id' => $f->id, 'body' => $f->body, 'author' => $f->author->name,
                'role' => $f->author->role->label(), 'at' => $f->created_at->format('Y-m-d H:i'),
            ]),
            // Nama proyek sudah tampil di halamannya. Tanpa relasi ini, Present tidak memeriksa akses proyek satu per satu.
            'meetings' => CalendarEvent::where('project_id', $project->id)->where('type', 'meeting')
                ->with(['creator', 'attendees'])->orderBy('starts_at')->get()
                ->map(fn (CalendarEvent $e) => ['canUpdate' => $schedule && $e->created_by === $user->id] + Present::event($e->setRelation('project', null), $user)),
            'people' => $schedule && in_array($section, [null, 'meeting'], true) ? User::orderBy('name')->get()->map(Present::person(...)) : [],
            'canSchedule' => $schedule,
            'pending' => $project->approvals()->where('status', ApprovalStatus::Menunggu)->pluck('type'),
            'candidates' => $manage && $section === 'tim'
                ? User::whereIn('role', [Role::Manajer, Role::Anggota])->whereNotIn('id', $project->members->modelKeys())->orderBy('name')->get()->map(Present::person(...))
                : [],
            'kinds' => Document::KINDS,
            'canManage' => $manage,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        Gate::authorize('create', Project::class);
        $user = $request->user();
        $picksManager = $user->role === Role::KepalaUnit;

        $data = $request->validate([
            'name' => 'required|string|max:255',
            'description' => 'nullable|string|max:2000',
            'start_date' => 'required|date_format:Y-m-d|after:2000-01-01',
            'end_date' => 'required|date_format:Y-m-d|after:start_date|before:2100-01-01',
            'budget' => 'required|integer|min:1|max:1000000000000000',
            'reason' => 'required|string|max:1000',
            'manager_id' => $picksManager
                ? ['required', Rule::exists('users', 'id')->where('role', Role::Manajer->value)->where('unit_id', $user->unit_id)]
                : 'exclude',
        ]);

        $project = DB::transaction(function () use ($data, $user) {
            $project = Project::create([
                ...collect($data)->except('reason'),
                'manager_id' => $data['manager_id'] ?? $user->id,
                'unit_id' => $user->unit_id,
                'status' => ProjectStatus::Diajukan,
            ]);
            $project->members()->attach($project->manager_id);
            $project->approvals()->create([
                'requested_by' => $user->id, 'type' => ApprovalType::ProyekBaru,
                'reason' => $data['reason'], 'status' => ApprovalStatus::Menunggu,
            ]);

            return $project;
        });

        return redirect("/proyek/{$project->id}")->with('message', 'Proyek diajukan ke Direksi.');
    }

    public function updateSpent(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('manage', $project);
        $project->update($request->validate(['spent' => 'required|integer|min:0|max:1000000000000000']));

        return back()->with('message', 'Realisasi anggaran diperbarui.');
    }

    public function complete(Project $project): RedirectResponse
    {
        Gate::authorize('manage', $project);
        if (! $project->tasks()->exists() || $project->tasks()->where('status', '!=', TaskStatus::Selesai)->exists()) {
            throw ValidationException::withMessages(['project' => 'Selesaikan semua tugas sebelum menutup proyek.']);
        }
        if ($project->approvals()->where('status', ApprovalStatus::Menunggu)->exists()) {
            throw ValidationException::withMessages(['project' => 'Masih ada pengajuan yang menunggu keputusan Kepala Unit.']);
        }
        $project->update(['status' => ProjectStatus::Selesai]);

        return back()->with('message', 'Proyek ditandai selesai.');
    }
}
