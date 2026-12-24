<?php

namespace App\Http\Controllers;

use App\Models\Document;
use App\Models\Project;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class DocumentController extends Controller
{
    public function store(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('manage', $project);
        $project->documents()->create($request->validate([
            'name' => 'required|string|max:255',
            'kind' => ['required', Rule::in(Document::KINDS)],
            'url' => 'required|url:http,https|max:2000',
        ]) + ['added_by' => $request->user()->id]);

        return back()->with('message', 'Tautan dokumen ditambahkan.');
    }

    public function destroy(Project $project, Document $document): RedirectResponse
    {
        Gate::authorize('manage', $project);
        $document->delete();

        return back()->with('message', 'Tautan dokumen dihapus.');
    }
}
