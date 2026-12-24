<?php

namespace App\Http\Controllers;

use App\Enums\ApprovalStatus;
use App\Enums\ApprovalType;
use App\Models\Approval;
use App\Models\Project;
use App\Support\Present;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class ApprovalController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user();

        return Inertia::render('approvals', [
            'approvals' => Approval::whereIn('project_id', Project::visibleTo($user)->select('id'))
                ->with(['project.unit', 'requester', 'endorser', 'decider'])->latest('id')->get()
                ->map(fn (Approval $a) => Present::approval($a, $user)),
        ]);
    }

    /** Manajer mengajukan perubahan jadwal atau anggaran. */
    public function store(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('manage', $project);
        $isSchedule = $request->input('type') === ApprovalType::Jadwal->value;
        $data = $request->validate([
            'type' => ['required', Rule::in([ApprovalType::Jadwal->value, ApprovalType::Anggaran->value])],
            'new_value' => $isSchedule
                ? ['required', 'date_format:Y-m-d', 'after:'.$project->end_date->toDateString(), 'before:2100-01-01']
                : ['required', 'integer', 'min:1', 'max:1000000000000000', Rule::notIn([$project->budget])],
            'reason' => 'required|string|max:1000',
        ], [
            'new_value.after' => 'Tenggat baru harus setelah tenggat sekarang.',
            'new_value.not_in' => 'Anggaran baru sama dengan anggaran sekarang.',
        ]);

        DB::transaction(function () use ($project, $data, $isSchedule, $request) {
            Project::whereKey($project->id)->lockForUpdate()->first();
            if ($project->approvals()->where('type', $data['type'])->where('status', ApprovalStatus::Menunggu)->exists()) {
                throw ValidationException::withMessages(['type' => 'Masih ada pengajuan sejenis yang menunggu keputusan.']);
            }
            $project->approvals()->create($data + [
                'requested_by' => $request->user()->id,
                'old_value' => $isSchedule ? $project->end_date->toDateString() : $project->budget,
                'status' => ApprovalStatus::Menunggu,
            ]);
        });

        return back()->with('message', 'Pengajuan dikirim ke Kepala Unit.');
    }

    public function decide(Request $request, Approval $approval): RedirectResponse
    {
        Gate::authorize('decide', $approval);
        $data = $request->validate([
            'approve' => 'required|boolean',
            'note' => ['nullable', 'string', 'max:1000', Rule::requiredIf(! $request->boolean('approve'))],
        ]);
        $approval->decide($request->user(), $request->boolean('approve'), $data['note'] ?? null);

        return back()->with('message', match ($approval->status) {
            ApprovalStatus::Menunggu => 'Pengajuan disetujui dan diteruskan ke Direksi.',
            ApprovalStatus::Disetujui => 'Pengajuan disetujui.',
            ApprovalStatus::Ditolak => 'Pengajuan ditolak.',
        });
    }
}
