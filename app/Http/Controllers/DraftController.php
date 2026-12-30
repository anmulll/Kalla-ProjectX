<?php

namespace App\Http\Controllers;

use App\Enums\ApprovalStatus;
use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Document;
use App\Models\Project;
use App\Models\User;
use App\Support\Assign;
use App\Support\Prd;
use App\Support\Present;
use Closure;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/** Draf pengajuan proyek: tim, berkas, isian yang dibaca dari PRD, pembagian tugas, lalu diajukan. */
class DraftController extends Controller
{
    public static function page(Request $request, Project $project): Response
    {
        $user = $request->user();
        $edit = $user->can('manage', $project);
        $project->load(['unit', 'manager', 'members', 'documents.adder']);
        $reasons = Assign::reasons($project);
        $last = $project->approvals()->where('type', ApprovalType::ProyekBaru)->with('decider')->latest('id')->first();

        return Inertia::render('project-draft', [
            'project' => [
                'id' => $project->id, 'name' => $project->name, 'description' => $project->description, 'unitId' => $project->unit_id,
                'start' => $project->start_date->toDateString(), 'end' => $project->end_date->toDateString(), 'budget' => $project->budget,
                'manager' => $project->manager->name, 'managerId' => $project->manager_id, 'missing' => $project->draft_missing ?? [],
            ],
            'team' => Present::team($project),
            'candidates' => $edit ? User::active()->whereIn('role', [Role::Manajer, Role::Anggota])->whereNotIn('id', $project->members->modelKeys())->orderBy('name')->get()->map(Present::person(...)) : [],
            'documents' => $project->documents->sortByDesc('id')->values()->map(Present::document(...)),
            'prdReport' => self::prdReport($project),
            'tasks' => $project->tasks()->orderBy('start_date')->orderBy('id')->get()->map(fn ($t) => [
                'id' => $t->id, 'phase' => $t->phase, 'title' => $t->title, 'start' => $t->start_date->toDateString(), 'due' => $t->due_date->toDateString(), 'assigneeId' => $t->assignee_id,
            ] + $reasons[$t->id]),
            'units' => ProjectController::units(),
            'managers' => $user->can('assignManager', $project) ? ProjectController::managersOf($user) : [],
            'canEdit' => $edit,
            'canDelete' => $edit && $project->status === ProjectStatus::Draf,
            // Catatan Kepala ICT bila pengajuan sebelumnya dikembalikan.
            'returned' => $project->status === ProjectStatus::Ditolak && $last?->status === ApprovalStatus::Ditolak ? ['note' => $last->note, 'decider' => $last->decider?->name] : null,
        ]);
    }

    public function template(Request $request): BinaryFileResponse
    {
        Gate::authorize('create', Project::class);
        $path = tempnam(sys_get_temp_dir(), 'prd');
        Prd::write($path, Prd::template());

        return response()->download($path, 'Template PRD.docx')->deleteFileAfterSend();
    }

    public function prd(Request $request, Project $project): RedirectResponse
    {
        $this->check($project);
        $request->validate(['file' => ['required', 'file', 'extensions:docx', 'max:5120']], ['file.extensions' => 'Upload PRD dalam format Word (.docx).']);
        $file = $request->file('file');
        $found = Prd::read($file->getRealPath());
        $request->merge(['name' => 'PRD', 'kind' => 'PRD']);

        $this->whileDraft($project, function (Project $project) use ($request, $found) {
            Document::add($request, $project);
            if ($found['tasks']) {
                $this->fill($project, $found);
                Assign::apply($project);
            } else {
                $this->fillDetails($project, $found);
            }
        });

        return back()->with('message', $found['tasks']
            ? 'PRD dibaca: '.count($found['tasks']).' task di-generate. Cek Hasil baca PRD sebelum submit.'
            : 'PRD disimpan, tetapi tabel task tidak terbaca. Cek Hasil baca PRD, lalu tambah task manual.');
    }

    /** Tanpa tabel task: isian yang terbaca tetap dipakai, task yang sudah ada tidak disentuh. */
    private function fillDetails(Project $project, array $found): void
    {
        $read = array_filter(Arr::only($found, array_keys(Prd::TITLES)), fn ($value) => $value !== null);
        if (($read['end_date'] ?? $project->end_date->toDateString()) <= ($read['start_date'] ?? $project->start_date->toDateString())) {
            unset($read['start_date'], $read['end_date']);
        }
        $project->update($read
            + (isset($read['end_date']) ? ['initial_end_date' => $read['end_date']] : [])
            + ['draft_missing' => array_values(array_diff($project->draft_missing ?? [], array_keys($read)))]);
    }

    /** Dibaca lagi dari berkas PRD terakhir, jadi laporannya tetap ada setelah halaman dimuat ulang. */
    private static function prdReport(Project $project): ?array
    {
        $prd = $project->documents->where('kind', 'PRD')->sortByDesc('id')->first();
        // Hanya berkas Word. PRD berupa PDF atau tautan tidak dibaca.
        if (! $prd?->path || ! preg_match('/word|zip/', (string) $prd->mime) || ! Storage::exists($prd->path)) {
            return null;
        }

        return Cache::remember("prd:$prd->path", now()->addDay(), fn () => Prd::report(Prd::read(Storage::path($prd->path))));
    }

    private function fill(Project $project, array $found): void
    {
        $missing = array_values(array_filter(['description', 'start_date', 'end_date', 'budget'], fn (string $key) => $found[$key] === null));
        $start = $found['start_date'] ? $project->start_date->parse($found['start_date']) : today();
        $total = array_sum(array_column($found['tasks'], 'days'));
        $end = $found['end_date'] && $found['end_date'] > $start->toDateString() ? $start->parse($found['end_date']) : $start->copy()->addDays($total);
        if (! $found['end_date'] || $found['end_date'] <= $start->toDateString()) {
            $missing = array_values(array_unique([...$missing, 'end_date']));
        }

        $project->update([
            'description' => $found['description'] ?? $project->description,
            'start_date' => $start, 'end_date' => $end, 'initial_end_date' => $end, 'budget' => $found['budget'] ?? 0, 'draft_missing' => $missing,
        ]);

        // Membaca ulang PRD mengganti rencana tugasnya. Belum ada yang dikerjakan.
        $project->tasks()->where('status', TaskStatus::Belum)->get()->each->delete();
        // Tugas berurutan. Bila jumlah harinya melebihi lama proyek, semuanya dimampatkan.
        $scale = min(1, $start->diffInDays($end) / max(1, $total));
        $day = 0;
        foreach ($found['tasks'] as $task) {
            $from = $start->copy()->addDays((int) floor($day * $scale));
            $day += $task['days'];
            $project->tasks()->create([
                'phase' => $task['phase'], 'title' => $task['title'], 'description' => $task['description'], 'assignee_id' => $project->manager_id,
                'start_date' => $from, 'due_date' => $start->copy()->addDays((int) ceil($day * $scale))->max($from), 'status' => TaskStatus::Belum,
            ]);
        }
    }

    public function update(Request $request, Project $project): RedirectResponse
    {
        $this->check($project);
        $this->whileDraft($project, fn (Project $project) => $this->save($request, $project));

        return back()->with('message', 'Data project disimpan.');
    }

    private function save(Request $request, Project $project): void
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'description' => 'nullable|string|max:2000',
            'unit_id' => ['required', 'integer', Rule::in([0, ...ProjectController::units()->pluck('id')])],
            'start_date' => 'required|date_format:Y-m-d|after:2000-01-01',
            'end_date' => 'required|date_format:Y-m-d|after:start_date|after_or_equal:today|before:2100-01-01',
            'budget' => 'required|integer|min:1|max:1000000000000000',
        ]);
        $before = $project->start_date;
        $project->update(['unit_id' => $data['unit_id'] ?: null, 'initial_end_date' => $data['end_date'], 'draft_missing' => []] + $data);
        // Tugas ikut bergeser hanya bila jadwal barunya tidak lagi memuat semuanya.
        if ($this->outside($project)) {
            $days = (int) $before->diffInDays($project->start_date);
            foreach ($project->tasks()->get() as $task) {
                $task->fill(['start_date' => $task->start_date->addDays($days), 'due_date' => $task->due_date->addDays($days)]);
                $task->plan();
                $task->save();
            }
        }
    }

    /** Jumlah tugas di luar jadwal proyek. */
    private function outside(Project $project): int
    {
        return $project->tasks()->where(fn ($q) => $q->where('start_date', '<', $project->start_date)->orWhere('due_date', '>', $project->end_date))->count();
    }

    /** Hanya draf yang belum pernah diajukan. Yang sudah punya keputusan tetap disimpan sebagai riwayat. */
    public function destroy(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('manage', $project);
        abort_unless($project->status === ProjectStatus::Draf, 403);
        $folders = $this->whileDraft($project, function (Project $project) {
            abort_unless($project->status === ProjectStatus::Draf, 403);
            $folders = ["dokumen/$project->id", ...$project->tasks()->get()->map->fileFolder()];
            $project->delete();

            return $folders;
        });
        array_map(Storage::deleteDirectory(...), $folders);

        return redirect('/proyek')->with('message', "Draft $project->name dihapus.");
    }

    public function assign(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('manage', $project);
        abort_unless($project->isDraft() || $project->status === ProjectStatus::Persiapan, 403);
        $count = Assign::apply($project);

        return back()->with('message', "$count task di-assign. Review dan edit bila perlu.");
    }

    public function assignee(Request $request, Project $project): RedirectResponse
    {
        $this->check($project);
        $data = $request->validate(['task_id' => ['required', Rule::exists('tasks', 'id')->where('project_id', $project->id)], 'assignee_id' => ['required', $project->memberRule()]]);
        $this->whileDraft($project, fn (Project $project) => $project->tasks()->whereKey($data['task_id'])->update(['assignee_id' => $data['assignee_id']]));

        return back();
    }

    public function submit(Request $request, Project $project, ProjectController $projects): RedirectResponse
    {
        $this->check($project);
        $data = $request->validate(['reason' => 'required|string|max:1000'], attributes: ['reason' => 'alasan']);
        DB::transaction(function () use ($project, $projects, $request, $data) {
            // Dikunci dan diperiksa lagi, supaya klik ganda tidak membuat dua pengajuan.
            $project = Project::whereKey($project->id)->lockForUpdate()->firstOrFail();
            abort_unless($project->isDraft(), 403);
            // Isian yang belum disimpan ikut dikirim bersama pengajuannya.
            if ($request->has('name')) {
                $this->save($request, $project);
            }
            $outside = $this->outside($project);
            $problem = match (true) {
                ! $project->documents()->where('kind', 'PRD')->exists() => 'Upload PRD lebih dulu.',
                (bool) $project->draft_missing || $project->budget < 1 => 'Lengkapi dan simpan data project lebih dulu.',
                $project->end_date->lt(today()) => 'Deadline project sudah lewat.',
                ! $project->tasks()->exists() => 'Belum ada task.',
                $outside > 0 => "$outside task berada di luar jadwal project. Ubah tanggal task atau jadwal project-nya.",
                default => null,
            };
            if ($problem) {
                throw ValidationException::withMessages(['reason' => $problem]);
            }
            $project->update(['status' => ProjectStatus::Diajukan]);
            $projects->propose($project, $request->user(), $data['reason']);
        });

        return redirect("/proyek/$project->id")->with('message', 'Project di-submit ke Kepala ICT.');
    }

    private function check(Project $project): void
    {
        Gate::authorize('manage', $project);
        abort_unless($project->isDraft(), 403);
    }

    /** Proyeknya dikunci dan diperiksa lagi, supaya pengajuan yang berjalan bersamaan tidak berubah sesudahnya. */
    private function whileDraft(Project $project, Closure $write): mixed
    {
        return DB::transaction(function () use ($project, $write) {
            $locked = Project::whereKey($project->id)->lockForUpdate()->firstOrFail();
            abort_unless($locked->isDraft(), 403);

            return $write($locked);
        });
    }
}
