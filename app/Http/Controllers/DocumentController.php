<?php

namespace App\Http\Controllers;

use App\Models\Document;
use App\Models\Project;
use App\Support\Files;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class DocumentController extends Controller
{
    public function store(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('manage', $project);
        $document = Document::add($request, $project);

        return back()->with('message', $document->path ? 'Dokumen diunggah.' : 'Tautan dokumen ditambahkan.');
    }

    public function show(Project $project, Document $document): StreamedResponse
    {
        Gate::authorize('view', $project);
        abort_unless((bool) $document->path, 404);

        return Files::open($document->path, $document->fileName(), $document->mime);
    }

    public function destroy(Request $request, Project $project, Document $document): RedirectResponse
    {
        Gate::authorize('manage', $project);
        DB::transaction(function () use ($project, $document, $request) {
            $document->delete();
            $project->log($request->user(), 'dokumen', "menghapus dokumen $document->name");
        });
        if ($document->path) {
            Storage::delete($document->path);
        }

        return back()->with('message', $document->path ? 'Dokumen dihapus.' : 'Tautan dokumen dihapus.');
    }
}
