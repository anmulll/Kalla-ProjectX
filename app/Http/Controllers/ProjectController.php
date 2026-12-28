<?php

namespace App\Http\Controllers;

use App\Enums\ApprovalStatus;
use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Approval;
use App\Models\CalendarEvent;
use App\Models\Document;
use App\Models\Expense;
use App\Models\Notice;
use App\Models\Project;
use App\Models\ProjectTemplate;
use App\Models\Task;
use App\Models\User;
use App\Support\Curve;
use App\Support\Forecast;
use App\Support\Present;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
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
            ->withCount(['openFeedback', 'approvals as waiting_count' => fn ($q) => $q->where('status', ApprovalStatus::Menunggu)])
            ->orderBy('name')->get()->loadMissing(['tasks.assignee', 'tasks.dependencies']);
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
                'openFeedback' => $p->open_feedback_count,
            ]),
            'managers' => self::managersOf($user),
            'templates' => Present::templates($user),
        ]);
    }

    private const RECENT = 5;

    public function show(Request $request, Project $project, ?string $section = null): Response
    {
        Gate::authorize('view', $project);
        $user = $request->user();
        $manage = $user->can('manage', $project);
        $schedule = $user->can('addEvent', $project);
        $project = Project::withHealth()->with(['unit', 'manager', 'members', 'documents.adder', 'feedback.author', 'feedback.handler'])->findOrFail($project->id);

        $answers = $user->can('answerFeedback', $project);
        $proposal = $project->approvals()->where('type', ApprovalType::ProyekBaru)->with('decider')->latest('id')->first();

        $tasks = $project->tasks->load(['assignee', 'dependencies'])->each(fn (Task $t) => $t->setRelation('project', $project));

        $logs = $project->logs()->with('user')->latest()->latest('id');
        $logCount = (clone $logs)->count();

        return Inertia::render($section ? 'project-section' : 'project', [
            'section' => $section,
            'project' => Present::project($project) + ['description' => $project->description, 'managerId' => $project->manager_id, 'budgetLimit' => $project->budgetLimit()],
            'tasks' => $tasks->map(fn (Task $t) => Present::task($t, $user)),
            'documents' => $project->documents->sortByDesc('id')->values()->map(Present::document(...)),
            'feedback' => $project->feedback->sortByDesc('id')->values()->map(fn ($f) => [
                'id' => $f->id, 'body' => $f->body, 'author' => $f->author->name,
                'role' => $f->author->role->label(), 'at' => $f->created_at->format('Y-m-d H:i'),
                'reply' => $f->reply, 'handler' => $f->handler?->name, 'handledAt' => $f->handled_at?->format('Y-m-d H:i'),
                // Tulisan manajer proyek sendiri tidak perlu ditindaklanjuti.
                'open' => ! $f->handled_at && $f->author_id !== $project->manager_id,
            ]),
            // Nama proyek sudah tampil di halamannya. Tanpa relasi ini, Present tidak memeriksa akses proyek satu per satu.
            'meetings' => CalendarEvent::where('project_id', $project->id)->where('type', 'meeting')
                ->with(['creator', 'attendees'])->orderBy('starts_at')->get()
                ->map(fn (CalendarEvent $e) => ['canUpdate' => $schedule && $e->created_by === $user->id] + Present::event($e->setRelation('project', null), $user)),
            'people' => $schedule && in_array($section, [null, 'meeting'], true) ? User::orderBy('name')->get()->map(Present::person(...)) : [],
            'canSchedule' => $schedule,
            'budget' => [
                'categories' => Expense::CATEGORIES,
                'plan' => (object) $project->budgetItems()->pluck('amount', 'category')->all(),
                'used' => (object) $project->expenses()->groupBy('category')->selectRaw('category, SUM(amount) as total')->pluck('total', 'category')->map(fn ($total) => (int) $total)->all(),
                // Daftar lengkapnya hanya dikirim ke halamannya sendiri.
                'expenses' => $section === 'anggaran' ? $project->expenses()->with('user')->latest('spent_on')->latest('id')->get()->map(Present::expense(...)) : [],
            ],
            'expenseCount' => $project->expenses()->count(),
            'curve' => in_array($section, [null, 'timeline'], true) ? Curve::of($project) : [],
            'forecast' => Forecast::of($project),
            'risks' => $project->risks()->with('owner')->get()->map(Present::risk(...)),
            'pending' => $project->approvals()->where('status', ApprovalStatus::Menunggu)->pluck('type'),
            'candidates' => $manage && $section === 'tim'
                ? User::whereIn('role', [Role::Manajer, Role::Anggota])->whereNotIn('id', $project->members->modelKeys())->orderBy('name')->get()->map(Present::person(...))
                : [],
            // Riwayat lengkap hanya dikirim ke halamannya sendiri.
            'logs' => (match ($section) {
                null => $logs->limit(self::RECENT)->get(),
                'riwayat' => $logs->get(),
                default => collect(),
            })->map(Present::log(...)),
            'logCount' => $logCount,
            'kinds' => Document::KINDS,
            'canManage' => $manage,
            'canAnswer' => $answers,
            'nextStatuses' => $user->can('changeStatus', $project) ? array_column($project->status->next(), 'value') : [],
            'canResubmit' => $user->can('resubmit', $project),
            'canSaveTemplate' => $user->can('saveTemplate', $project),
            'template' => $project->template?->only('id', 'name'),
            // Untuk mengisi proyek yang masih kosong, atau memperbaiki pengajuannya.
            'templates' => $tasks->isEmpty() && ($manage || $user->can('resubmit', $project)) ? Present::templates($user) : [],
            'canAssignManager' => $user->can('assignManager', $project),
            'managers' => self::managersOf($user),
            // Pengajuan proyek yang terakhir, untuk menampilkan catatan penolakan dan mengisi ulang formulirnya.
            'proposal' => $proposal ? ['reason' => $proposal->reason, 'note' => $proposal->note, 'decider' => $proposal->decider?->name] : null,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        Gate::authorize('create', Project::class);
        $user = $request->user();
        [$data, $reason] = $this->proposal($request);

        [$project, $approval] = DB::transaction(function () use ($data, $reason, $user) {
            $project = Project::create($data + ['manager_id' => $user->id, 'unit_id' => $user->unit_id, 'status' => ProjectStatus::Diajukan]);
            $project->members()->attach($project->manager_id);

            return [$project, $this->propose($project, $user, $reason)];
        });

        return redirect("/proyek/{$project->id}")->with('message', 'Proyek diajukan ke '.$approval->decidingRole()->label().'.');
    }

    /** Memperbaiki proyek yang ditolak atau ditarik, lalu mengajukannya lagi. */
    public function resubmit(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('resubmit', $project);
        [$data, $reason] = $this->proposal($request);

        $approval = DB::transaction(function () use ($project, $data, $reason, $request) {
            $current = Project::whereKey($project->id)->lockForUpdate()->firstOrFail();
            if ($current->status !== $project->status) {
                throw ValidationException::withMessages(['reason' => 'Proyek ini sudah diajukan lagi.']);
            }
            // Belum pernah berjalan, jadi anggaran awalnya ikut angka yang baru.
            $current->update($data + ['initial_budget' => $data['budget'], 'status' => ProjectStatus::Diajukan]);
            $current->assignManager($current->manager_id);

            return $this->propose($current, $request->user(), $reason);
        });

        return back()->with('message', 'Proyek diajukan lagi ke '.$approval->decidingRole()->label().'.');
    }

    /** @return array{array<string, mixed>, string} Isian proyek dan alasannya. Hanya Kepala Unit yang memilih manajer. */
    private function proposal(Request $request): array
    {
        $user = $request->user();
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'description' => 'nullable|string|max:2000',
            'start_date' => 'required|date_format:Y-m-d|after:2000-01-01',
            'end_date' => 'required|date_format:Y-m-d|after:start_date|before:2100-01-01',
            'budget' => 'required|integer|min:1|max:1000000000000000',
            'reason' => 'required|string|max:1000',
            'template_id' => ['nullable', Rule::in(ProjectTemplate::visibleTo($user)->pluck('id'))],
            'manager_id' => $user->role === Role::KepalaUnit ? self::managerRule($user) : 'exclude',
        ]);

        return [Arr::except($data, 'reason'), $data['reason']];
    }

    private function propose(Project $project, User $by, string $reason): Approval
    {
        $approval = $project->approvals()->create([
            'requested_by' => $by->id, 'type' => ApprovalType::ProyekBaru,
            // Dicatat di sini karena anggaran proyek bisa berubah sesudahnya.
            'new_value' => $project->budget, 'reason' => $reason, 'status' => ApprovalStatus::Menunggu,
        ]);
        $approval->record('ajukan', $by);
        Notice::send([$project->manager_id], $by, 'tim', "Proyek yang Anda kelola diajukan: $project->name", null, "/proyek/$project->id", $project);

        return $approval;
    }

    private static function managerRule(User $head): array
    {
        return ['required', Rule::exists('users', 'id')->where('role', Role::Manajer->value)->where('unit_id', $head->unit_id)];
    }

    /** Manajer di unit Kepala Unit ini, untuk pilihan di formulir. */
    public static function managersOf(User $user): Collection
    {
        return $user->role === Role::KepalaUnit
            ? User::where('role', Role::Manajer)->where('unit_id', $user->unit_id)->orderBy('name')->get()->map(Present::person(...))
            : collect();
    }

    public function changeManager(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('assignManager', $project);
        $data = $request->validate(['manager_id' => self::managerRule($request->user())]);
        $id = (int) $data['manager_id'];
        if ($id !== $project->manager_id) {
            DB::transaction(function () use ($project, $id, $request) {
                [$old, $new] = [$project->manager, User::find($id)];
                $project->assignManager($id);
                $project->log($request->user(), 'tim', 'mengganti manajer proyek', "$old->name menjadi $new->name");
                Notice::send([$new], $request->user(), 'tim', "Anda sekarang mengelola $project->name", "Menggantikan $old->name", "/proyek/$project->id", $project);
                Notice::send([$old], $request->user(), 'tim', "$project->name sekarang dikelola $new->name", 'Anda tetap di tim proyek ini.', "/proyek/$project->id", $project);
            });
        }

        return back()->with('message', 'Manajer proyek diganti.');
    }

    public function complete(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('manage', $project);
        if (! $project->tasks()->exists() || $project->tasks()->where('status', '!=', TaskStatus::Selesai)->exists()) {
            throw ValidationException::withMessages(['project' => 'Selesaikan semua tugas sebelum menutup proyek.']);
        }
        if ($project->approvals()->where('status', ApprovalStatus::Menunggu)->exists()) {
            throw ValidationException::withMessages(['project' => 'Masih ada pengajuan yang menunggu keputusan.']);
        }
        DB::transaction(function () use ($project, $request) {
            $project->update(['status' => ProjectStatus::Selesai]);
            $project->log($request->user(), 'status', 'menandai proyek selesai');
            $heads = User::where('role', Role::KepalaUnit)->where('unit_id', $project->unit_id)->pluck('id');
            Notice::send([...$heads, ...$project->members->modelKeys()], $request->user(), 'status', "Proyek selesai: $project->name", null, "/proyek/$project->id", $project);
        });

        return back()->with('message', 'Proyek ditandai selesai.');
    }
}
