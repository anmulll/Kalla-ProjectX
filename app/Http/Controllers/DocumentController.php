<?php

namespace App\Http\Controllers;

use App\Models\Document;
use App\Models\Project;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class DocumentController extends Controller
{
    public function store(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('manage', $project);
        $document = $project->documents()->create($request->validate(Document::rules()) + ['added_by' => $request->user()->id]);
        $project->log($request->user(), 'dokumen', "menambahkan dokumen $document->name");

        return back()->with('message', 'Tautan dokumen ditambahkan.');
    }

    public function destroy(Request $request, Project $project, Document $document): RedirectResponse
    {
        Gate::authorize('manage', $project);
        $document->delete();
        $project->log($request->user(), 'dokumen', "menghapus dokumen $document->name");

        return back()->with('message', 'Tautan dokumen dihapus.');
    }
}
