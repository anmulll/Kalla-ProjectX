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
                ->with(['project' => fn ($q) => $q->withProgress()->with('unit'), 'requester', 'endorser', 'decider'])->latest('id')->get()
                ->map(fn (Approval $a) => Present::approval($a, $user)),
        ]);
    }

    /** Manajer mengajukan perubahan jadwal, anggaran, atau status proyek. */
    public function store(Request $request, Project $project): RedirectResponse
    {
        $type = ApprovalType::tryFrom((string) $request->input('type'));
        Gate::authorize($type === ApprovalType::Status ? 'changeStatus' : 'manage', $project);
        $data = $request->validate([
            'type' => ['required', Rule::in([ApprovalType::Jadwal->value, ApprovalType::Anggaran->value, ApprovalType::Status->value])],
            'new_value' => match ($type) {
                ApprovalType::Jadwal => ['required', 'date_format:Y-m-d', 'after:'.$project->end_date->toDateString(), 'before:2100-01-01'],
                ApprovalType::Status => ['required', Rule::in(array_column($project->status->next(), 'value'))],
                default => ['required', 'integer', 'min:'.max(1, $project->spent), 'max:1000000000000000', Rule::notIn([$project->budget])],
            },
            'reason' => 'required|string|max:1000',
        ], [
            'new_value.after' => 'Tenggat baru harus setelah tenggat sekarang.',
            'new_value.min' => 'Anggaran baru tidak boleh di bawah realisasi, Rp '.number_format($project->spent, 0, ',', '.').'.',
            'new_value.not_in' => 'Anggaran baru sama dengan anggaran sekarang.',
        ]);

        $approval = DB::transaction(function () use ($project, $data, $type, $request) {
            if (Project::whereKey($project->id)->lockForUpdate()->first()->status !== $project->status) {
                throw ValidationException::withMessages(['type' => 'Status proyek baru saja berubah. Muat ulang halaman ini.']);
            }
            if ($project->approvals()->where('type', $data['type'])->where('status', ApprovalStatus::Menunggu)->exists()) {
                throw ValidationException::withMessages(['type' => 'Masih ada pengajuan sejenis yang menunggu keputusan.']);
            }

            $approval = $project->approvals()->create($data + [
                'requested_by' => $request->user()->id,
                'old_value' => match ($type) {
                    ApprovalType::Jadwal => $project->end_date->toDateString(),
                    ApprovalType::Status => $project->status->value,
                    default => $project->budget,
                },
                'status' => ApprovalStatus::Menunggu,
            ]);
            $approval->record('ajukan', $request->user());

            return $approval;
        });

        return back()->with('message', 'Pengajuan dikirim ke '.$approval->decidingRole()->label().'.');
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
            default => 'Pengajuan ditolak.',
        });
    }

    public function withdraw(Request $request, Approval $approval): RedirectResponse
    {
        Gate::authorize('withdraw', $approval);
        $approval->withdraw($request->user());

        return back()->with('message', 'Pengajuan ditarik.');
    }
}
