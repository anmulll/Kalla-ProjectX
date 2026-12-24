<?php

namespace App\Http\Controllers;

use App\Models\Document;
use App\Models\Project;
use App\Models\Task;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class TaskDocumentController extends Controller
{
    /** Mengaitkan dokumen proyek yang sudah ada, atau menambah tautan baru yang juga tampil di Dokumen proyek. */
    public function store(Request $request, Project $project, Task $task): RedirectResponse
    {
        Gate::authorize('updateStatus', $task);
        if ($request->filled('document_id')) {
            $data = $request->validate(['document_id' => ['integer', Rule::exists('documents', 'id')->where('project_id', $project->id)]]);
            $task->documents()->syncWithoutDetaching([$data['document_id']]);
        } else {
            $data = $request->validate(Document::rules());
            DB::transaction(function () use ($project, $task, $data, $request) {
                $task->documents()->attach($project->documents()->create($data + ['added_by' => $request->user()->id]));
                $project->log($request->user(), 'dokumen', "menambahkan dokumen {$data['name']}");
            });
        }

        return back()->with('message', 'Dokumen dikaitkan dengan tugas.');
    }

    public function destroy(Project $project, Task $task, Document $document): RedirectResponse
    {
        Gate::authorize('updateStatus', $task);
        $task->documents()->detach($document);

        return back()->with('message', 'Dokumen dilepas dari tugas.');
    }
}
