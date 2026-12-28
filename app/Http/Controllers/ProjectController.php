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
use App\Models\Unit;
use App\Models\User;
use App\Support\Curve;
use App\Support\Forecast;
use App\Support\Github;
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
                'openFeedback' => $p->open_feedback_count,
            ]),
            'managers' => self::managersOf($user),
            'units' => self::units(),
            'templates' => Present::templates($user),
        ]);
    }

    private const RECENT = 5;

    public function show(Request $request, Project $project, ?string $section = null): Response
    {
        Gate::authorize('view', $project);
        if ($section === null && $project->isDraft()) {
            return DraftController::page($request, $project);
        }
        $user = $request->user();
        $manage = $user->can('manage', $project);
        $schedule = $user->can('addEvent', $project);
        $project = Project::withHealth()->with(['unit', 'manager', 'members', 'documents.adder', 'feedback.author.unit', 'feedback.handler'])->findOrFail($project->id);

        $answers = $user->can('answerFeedback', $project);
        $proposal = $project->approvals()->where('type', ApprovalType::ProyekBaru)->with('decider')->latest('id')->first();

        $tasks = $project->tasks->load(['assignee', 'dependencies'])->loadMax(Task::news(), 'created_at')->each(fn (Task $t) => $t->setRelation('project', $project));

        $logs = $project->logs()->with('user')->latest()->latest('id');
        $logCount = (clone $logs)->count();

        return Inertia::render($section ? 'project-section' : 'project', [
            'section' => $section,
            'project' => Present::project($project) + ['description' => $project->description, 'managerId' => $project->manager_id, 'unitId' => $project->unit_id,
                'initialEnd' => $project->initial_end_date->toDateString()],
            'closing' => $user->can('run', $project) ? $project->closing() : null,
            'tasks' => $tasks->map(fn (Task $t) => Present::task($t, $user)),
            'documents' => $project->documents->sortByDesc('id')->values()->map(Present::document(...)),
            'feedback' => $project->feedback->sortByDesc('id')->values()->map(fn ($f) => [
                'id' => $f->id, 'body' => $f->body, 'author' => $f->author->name,
                'role' => implode(', ', array_filter([$f->author->role->label(), $f->author->unit?->name])), 'at' => $f->created_at->format('Y-m-d H:i'),
                'reply' => $f->reply, 'handler' => $f->handler?->name, 'handledAt' => $f->handled_at?->format('Y-m-d H:i'),
                // Tulisan manajer proyek sendiri tidak perlu ditindaklanjuti.
                'open' => ! $f->handled_at && $f->author_id !== $project->manager_id,
            ]),
            // Nama proyek sudah tampil di halamannya. Tanpa relasi ini, Present tidak memeriksa akses proyek satu per satu.
            'meetings' => CalendarEvent::where('project_id', $project->id)->where('type', 'meeting')
                ->with(['creator', 'attendees'])->orderBy('starts_at')->get()
                ->map(fn (CalendarEvent $e) => Present::event($e->setRelation('project', $project), $user)),
            'people' => $schedule && in_array($section, [null, 'meeting'], true) ? User::active()->orderBy('name')->get()->map(Present::person(...)) : [],
            'canSchedule' => $schedule,
            'budget' => [
                'categories' => Expense::CATEGORIES,
                'plan' => (object) $project->budgetItems()->pluck('amount', 'category')->all(),
                'used' => (object) $project->expenses()->groupBy('category')->selectRaw('category, SUM(amount) as total')->pluck('total', 'category')->map(fn ($total) => (int) $total)->all(),
                // Daftarnya hanya dikirim ke halamannya sendiri.
                'expenses' => $section === 'anggaran' ? $project->expenses()->with('user')->latest('spent_on')->latest('id')->get()->map(Present::expense(...)) : [],
            ],
            'expenseCount' => $project->expenses()->count(),
            'curve' => in_array($section, [null, 'timeline'], true) ? Curve::of($project) : [],
            'forecast' => Forecast::of($project),
            'risks' => $project->risks()->with('owner')->get()->map(Present::risk(...)),
            'pending' => $project->approvals()->where('status', ApprovalStatus::Menunggu)->get()->map(fn (Approval $a) => $a->isHandover() ? 'serah_terima' : ($a->isPlan() ? 'rencana' : $a->type->value)),
            'candidates' => $manage && $section === 'tim'
                ? User::active()->whereIn('role', [Role::Manajer, Role::Anggota])->whereNotIn('id', $project->members->modelKeys())->orderBy('name')->get()->map(Present::person(...))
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
            'canRun' => $user->can('run', $project),
            // Untuk mengusulkan tenggat baru saat proyek dilanjutkan.
            'pausedAt' => $project->status === ProjectStatus::Ditunda ? $project->approvals()->where(['type' => ApprovalType::Status, 'status' => ApprovalStatus::Disetujui, 'new_value' => 'ditunda'])->latest('id')->first()?->decided_at->toDateString() : null,
            'canAnswer' => $answers,
            'nextStatuses' => $user->can('changeStatus', $project) ? array_column($project->status->next(), 'value') : [],
            'canResubmit' => $user->can('resubmit', $project),
            'canSaveTemplate' => $user->can('saveTemplate', $project),
            'template' => $project->template?->only('id', 'name'),
            // Untuk mengisi proyek yang masih kosong, atau memperbaiki pengajuannya.
            'templates' => $tasks->isEmpty() && ($manage || $user->can('resubmit', $project)) ? Present::templates($user) : [],
            'canAssignManager' => $user->can('assignManager', $project),
            'managers' => self::managersOf($user),
            'units' => self::units(),
            // Hanya orang ICT. Pengguna tidak menerima apa pun tentang repo.
            ...$section === null && $user->role !== Role::Pengguna ? [
                'repo' => $project->github_repo,
                'canLinkRepo' => $user->can('linkRepo', $project),
                // Diambil belakangan supaya halaman tidak menunggu GitHub.
                'github' => Inertia::defer(fn () => $project->github_repo ? Github::activity($project->github_repo) : null),
            ] : [],
            // Pengajuan proyek yang terakhir, untuk menampilkan catatan penolakan dan mengisi ulang formulirnya.
            'proposal' => $proposal ? ['reason' => $proposal->reason, 'note' => $proposal->note, 'decider' => $proposal->decider?->name] : null,
        ]);
    }

    public function linkRepo(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('linkRepo', $project);
        // Boleh ditempel sebagai alamat lengkap; yang disimpan hanya "pemilik/nama".
        $repo = preg_replace('~^(https?://)?(www\.)?github\.com/|(\.git)?/?$~i', '', trim((string) $request->input('repo')));
        $request->merge(['repo' => $repo ?: null]);
        $data = $request->validate(
            ['repo' => ['nullable', 'max:140', 'regex:~^[A-Za-z0-9-]+/(?!\.\.?$)[A-Za-z0-9._-]+$~']],
            ['repo.regex' => 'Tulis alamat repo GitHub, misalnya https://github.com/pemilik/nama.'],
        );
        $project->update(['github_repo' => $data['repo']]);

        return back()->with('message', $data['repo'] ? 'Repo dipasangkan.' : 'Repo dilepas.');
    }

    public function store(Request $request): RedirectResponse
    {
        Gate::authorize('create', Project::class);
        $user = $request->user();
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'unit_id' => ['required', 'integer', Rule::in([0, ...Unit::pluck('id')])],
            'template_id' => ['nullable', Rule::in(ProjectTemplate::visibleTo($user)->pluck('id'))],
            'manager_id' => $user->role === Role::KepalaIct ? self::managerRule() : 'exclude',
        ]);
        // Draf dulu. Tanggal dan anggarannya diisi dari PRD atau di halaman draf.
        $project = DB::transaction(function () use ($data, $user) {
            $project = Project::create(['unit_id' => $data['unit_id'] ?: null] + $data + [
                'manager_id' => $user->id, 'status' => ProjectStatus::Draf,
                'start_date' => today(), 'end_date' => today()->addDays(90), 'budget' => 0, 'draft_missing' => ['description', 'start_date', 'end_date', 'budget'],
            ]);
            $project->members()->attach($project->manager_id);
            $project->log($user, 'status', 'membuat draf pengajuan proyek');
            Notice::send([$project->manager_id], $user, 'proyek', "Lengkapi draf proyek $project->name", 'Undang tim, unggah PRD, lalu ajukan.', "/proyek/$project->id", $project);

            return $project;
        });

        return redirect("/proyek/{$project->id}")->with('message', 'Draf dibuat. Undang tim, lalu unggah PRD.');
    }

    /** Memperbaiki proyek yang ditolak atau ditarik, lalu mengajukannya lagi. */
    public function resubmit(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('resubmit', $project);
        [$data, $reason] = $this->proposal($request);

        DB::transaction(function () use ($project, $data, $reason, $request) {
            $current = Project::whereKey($project->id)->lockForUpdate()->firstOrFail();
            if ($current->status !== $project->status) {
                throw ValidationException::withMessages(['reason' => 'Proyek ini sudah diajukan lagi.']);
            }
            // Belum pernah berjalan, jadi tenggat awalnya ikut angka yang baru.
            $current->update($data + ['initial_end_date' => $data['end_date'], 'status' => ProjectStatus::Diajukan]);
            $current->assignManager($current->manager_id);

            $this->propose($current, $request->user(), $reason);
        });

        return back()->with('message', $request->user()->role === Role::KepalaIct ? 'Proyek disetujui dan masuk masa persiapan.' : 'Proyek diajukan lagi ke Kepala ICT.');
    }

    /** @return array{array<string, mixed>, string} Isian proyek dan alasannya. Hanya Kepala ICT yang memilih manajer. */
    private function proposal(Request $request): array
    {
        $user = $request->user();
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'description' => 'nullable|string|max:2000',
            'start_date' => 'required|date_format:Y-m-d|after:2000-01-01',
            'end_date' => 'required|date_format:Y-m-d|after:start_date|after_or_equal:today|before:2100-01-01',
            'budget' => 'required|integer|min:1|max:1000000000000000',
            'reason' => 'required|string|max:1000',
            'template_id' => ['nullable', Rule::in(ProjectTemplate::visibleTo($user)->pluck('id'))],
            'manager_id' => $user->role === Role::KepalaIct ? self::managerRule() : 'exclude',
            // 0 berarti semua unit. Harus dipilih, karena menentukan siapa yang bisa melihat proyek ini.
            'unit_id' => ['required', 'integer', Rule::in([0, ...Unit::pluck('id')])],
        ], ['end_date.after_or_equal' => 'Tenggat proyek tidak boleh sudah lewat.']);

        return [['unit_id' => $data['unit_id'] ?: null] + Arr::except($data, 'reason'), $data['reason']];
    }

    /** Kepala ICT yang memutuskan, jadi proyek yang diajukannya sendiri langsung disetujui. */
    public function propose(Project $project, User $by, string $reason): void
    {
        $approval = $project->approvals()->create([
            'requested_by' => $by->id, 'type' => ApprovalType::ProyekBaru,
            // Dicatat di sini karena anggaran proyek bisa berubah sesudahnya.
            'new_value' => $project->budget, 'reason' => $reason, 'status' => ApprovalStatus::Menunggu,
        ]);
        $approval->record('ajukan', $by);
        if ($by->role === Role::KepalaIct) {
            $approval->decide($by, true, null);
        }
    }

    private static function managerRule(): array
    {
        return ['required', Rule::exists('users', 'id')->where('role', Role::Manajer->value)->whereNull('disabled_at')];
    }

    /** Unit yang bisa menjadi pengguna hasil proyek. */
    public static function units(): Collection
    {
        return Unit::orderBy('name')->get(['id', 'name']);
    }

    /** Manajer yang bisa dipilih Kepala ICT di formulir. */
    public static function managersOf(User $user): Collection
    {
        return $user->role === Role::KepalaIct
            ? User::active()->where('role', Role::Manajer)->orderBy('name')->get()->map(Present::person(...))
            : collect();
    }

    public function changeManager(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('assignManager', $project);
        $data = $request->validate(['manager_id' => self::managerRule()]);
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

    /** Masa persiapan selesai: manajer mengajukan rencananya, lalu Kepala ICT memulai proyeknya. */
    public function start(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('manage', $project);
        abort_unless($project->status === ProjectStatus::Persiapan, 403);
        if ($problem = $project->startingProblem()) {
            throw ValidationException::withMessages(['project' => $problem]);
        }
        $data = $request->validate(['reason' => 'required|string|max:1000'], attributes: ['reason' => 'catatan']);
        Approval::submit($project, $request->user(), ApprovalType::Status, ProjectStatus::Berjalan->value, $data['reason']);

        return back()->with('message', 'Rencana diajukan ke Kepala ICT.');
    }

    /** Serah terima: manajer mengajukan proyeknya selesai, lalu Kepala ICT memeriksanya. */
    public function complete(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('run', $project);
        if ($problem = $project->closingProblem()) {
            throw ValidationException::withMessages(['project' => $problem]);
        }
        $data = $request->validate(['reason' => 'required|string|max:1000'], attributes: ['reason' => 'hasil proyek']);
        Approval::submit($project, $request->user(), ApprovalType::Status, ProjectStatus::Selesai->value, $data['reason']);

        return back()->with('message', 'Serah terima diajukan ke Kepala ICT.');
    }
}
