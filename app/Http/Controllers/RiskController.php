<?php

namespace App\Http\Controllers;

use App\Models\Notice;
use App\Models\Project;
use App\Models\Risk;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class RiskController extends Controller
{
    public function store(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('manage', $project);
        $data = $this->validated($request, $project);
        DB::transaction(function () use ($project, $data, $request) {
            $risk = $project->risks()->create($data);
            $project->log($request->user(), 'risiko', "mencatat risk $risk->title", "{$risk->rating()}. PIC {$risk->owner->name}");
            $this->tell($risk, $project, $request);
        });

        return back()->with('message', 'Risk dicatat.');
    }

    public function update(Request $request, Project $project, Risk $risk): RedirectResponse
    {
        Gate::authorize('manage', $project);
        $risk->fill($this->validated($request, $project) + $request->validate(['status' => ['required', Rule::in(Risk::STATUSES)]]));
        if ($risk->isDirty()) {
            DB::transaction(function () use ($risk, $project, $request) {
                $risk->save();
                $action = match ($risk->wasChanged('status') ? $risk->status : null) {
                    'terbuka' => "membuka lagi risk $risk->title",
                    'terjadi' => "menandai risk $risk->title sudah terjadi",
                    'ditutup' => "menutup risk $risk->title",
                    default => "meng-edit risk $risk->title",
                };
                $project->log($request->user(), 'risiko', $action, "{$risk->rating()}. PIC {$risk->owner->name}");
                if ($risk->wasChanged('owner_id')) {
                    $this->tell($risk, $project, $request);
                }
            });
        }

        return back()->with('message', 'Risk diperbarui.');
    }

    public function destroy(Request $request, Project $project, Risk $risk): RedirectResponse
    {
        Gate::authorize('manage', $project);
        DB::transaction(function () use ($project, $risk, $request) {
            $risk->delete();
            $project->log($request->user(), 'risiko', "menghapus risk $risk->title");
        });

        return back()->with('message', 'Risk dihapus.');
    }

    private function tell(Risk $risk, Project $project, Request $request): void
    {
        Notice::send([$risk->owner_id], $request->user(), 'risiko', "Anda memegang risk: $risk->title", $risk->mitigation, "/proyek/$project->id/risiko", $project);
    }

    private function validated(Request $request, Project $project): array
    {
        return $request->validate([
            'title' => 'required|string|max:255',
            'likelihood' => 'required|integer|between:1,3',
            'impact' => 'required|integer|between:1,3',
            'mitigation' => 'required|string|max:1000',
            'owner_id' => ['required', $project->memberRule()],
        ]);
    }
}
