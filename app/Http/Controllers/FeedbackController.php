<?php

namespace App\Http\Controllers;

use App\Models\Project;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class FeedbackController extends Controller
{
    public function __invoke(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('view', $project);
        $project->feedback()->create($request->validate(['body' => 'required|string|max:2000']) + ['author_id' => $request->user()->id]);

        return back()->with('message', 'Feedback terkirim.');
    }
}
