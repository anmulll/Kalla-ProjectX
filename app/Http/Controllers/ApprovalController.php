<?php

namespace App\Http\Controllers;

use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Models\Approval;
use App\Models\Project;
use App\Support\Present;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class ApprovalController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user();

        return Inertia::render('approvals', [
            // Pembanding untuk yang memutuskan proyek baru. Jangan dinamai 'running': itu data menu samping.
            'ongoing' => Project::visibleTo($user)->where('status', ProjectStatus::Berjalan)->orderBy('end_date')->get()
                ->map(fn (Project $p) => ['id' => $p->id, 'name' => $p->name, 'start' => $p->start_date->toDateString(), 'end' => $p->end_date->toDateString(), 'budget' => $p->budget]),
            'approvals' => Approval::whereIn('project_id', Project::visibleTo($user)->select('id'))
                ->with(['project' => fn ($q) => $q->withProgress()->with('unit'), 'requester', 'decider'])->latest('id')->get()
                ->map(fn (Approval $a) => Present::approval($a, $user)),
        ]);
    }

    /** Manajer mengajukan perubahan jadwal, anggaran, atau status proyek. */
    public function store(Request $request, Project $project): RedirectResponse
    {
        $type = ApprovalType::tryFrom((string) $request->input('type'));
        Gate::authorize($type === ApprovalType::Status ? 'changeStatus' : 'manage', $project);
        // Draf hanya diajukan lewat halaman drafnya.
        abort_if($project->isDraft(), 403);
        $planned = (int) $project->budgetItems()->sum('amount');
        $data = $request->validate([
            'type' => ['required', Rule::in([ApprovalType::Jadwal->value, ApprovalType::Anggaran->value, ApprovalType::Status->value])],
            'new_value' => match ($type) {
                ApprovalType::Jadwal => ['required', 'date_format:Y-m-d', 'after:'.$project->end_date->toDateString(), 'before:2100-01-01'],
                ApprovalType::Status => ['required', Rule::in(array_column($project->status->next(), 'value'))],
                default => ['required', 'integer', 'min:'.max(1, $project->spent, $planned), 'max:1000000000000000', Rule::notIn([$project->budget])],
            },
            // Selama berhenti, waktunya habis tanpa pekerjaan. Jadi tenggat baru bisa ikut diajukan saat melanjutkan.
            'new_end_date' => $type === ApprovalType::Status && $request->input('new_value') === ProjectStatus::Berjalan->value
                ? ['nullable', 'date_format:Y-m-d', 'after:'.$project->end_date->toDateString(), 'after_or_equal:today', 'before:2100-01-01'] : 'exclude',
            'reason' => 'required|string|max:1000',
        ], [
            'new_end_date.after' => 'Deadline baru harus setelah deadline sekarang.',
            'new_end_date.after_or_equal' => 'Deadline baru tidak boleh sudah lewat.',
            'new_value.after' => 'Deadline baru harus setelah deadline sekarang.',
            'new_value.min' => $planned > $project->spent
                ? 'Budget baru tidak boleh di bawah breakdown-nya, '.Present::rupiah($planned).'. Kurangi breakdown-nya lebih dulu.'
                : 'Budget baru tidak boleh di bawah actual, '.Present::rupiah($project->spent).'.',
            'new_value.not_in' => 'Budget baru sama dengan budget sekarang.',
        ]);

        Approval::submit($project, $request->user(), $type, $data['new_value'], $data['reason'], $data['new_end_date'] ?? null);

        return back()->with('message', 'Request di-submit ke Kepala ICT.');
    }

    public function decide(Request $request, Approval $approval): RedirectResponse
    {
        Gate::authorize('decide', $approval);
        $data = $request->validate([
            'approve' => 'required|boolean',
            'note' => ['nullable', 'string', 'max:1000', Rule::requiredIf(! $request->boolean('approve'))],
        ]);
        $approval->decide($request->user(), $request->boolean('approve'), $data['note'] ?? null);

        return back()->with('message', $request->boolean('approve') ? 'Request di-approve.' : 'Request di-reject.');
    }

    public function withdraw(Request $request, Approval $approval): RedirectResponse
    {
        Gate::authorize('withdraw', $approval);
        $approval->withdraw($request->user());

        return back()->with('message', 'Request di-withdraw.');
    }
}
