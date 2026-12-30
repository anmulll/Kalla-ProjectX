<?php

namespace App\Http\Controllers;

use App\Models\Feedback;
use App\Models\Project;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class FeedbackController extends Controller
{
    public function store(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('view', $project);
        $data = $request->validate(['body' => 'required|string|max:2000']);
        // Yang belum dibalas menahan serah terima proyek. Pesan Project Manager tidak pernah dibalas, jadi tidak dibatasi.
        if ($request->user()->id !== $project->manager_id && $project->feedback()->where('author_id', $request->user()->id)->whereNull('handled_at')->count() >= Feedback::MAX_OPEN) {
            throw ValidationException::withMessages(['body' => Feedback::MAX_OPEN.' feedback Anda masih menunggu balasan. Tunggu dibalas dulu sebelum mengirim lagi.']);
        }
        DB::transaction(fn () => $project->feedback()->create($data + ['author_id' => $request->user()->id])->record('kirim', $request->user()));

        return back()->with('message', 'Feedback terkirim.');
    }

    /** Manajer menandai feedback sudah ditindaklanjuti, sekali saja. */
    public function answer(Request $request, Project $project, Feedback $feedback): RedirectResponse
    {
        Gate::authorize('answerFeedback', $project);
        $data = $request->validate(['reply' => 'required|string|max:500']);
        abort_if($feedback->author_id === $project->manager_id, 403);
        DB::transaction(function () use ($data, $request, $feedback) {
            $answered = Feedback::whereKey($feedback->id)->whereNull('handled_at')
                ->update($data + ['handled_by' => $request->user()->id, 'handled_at' => now()]);
            if (! $answered) {
                throw ValidationException::withMessages(['reply' => 'Feedback ini sudah di-follow up.']);
            }
            $feedback->refresh()->record('jawab', $request->user());
        });

        return back()->with('message', 'Feedback ditandai sudah di-follow up.');
    }
}
