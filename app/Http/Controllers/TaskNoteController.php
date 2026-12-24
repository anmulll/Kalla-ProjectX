<?php

namespace App\Http\Controllers;

use App\Models\Notice;
use App\Models\Project;
use App\Models\Task;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class TaskNoteController extends Controller
{
    /** Seperti feedback proyek: semua yang bisa melihat proyek boleh menulis. */
    public function __invoke(Request $request, Project $project, Task $task): RedirectResponse
    {
        Gate::authorize('view', $project);
        $data = $request->validate(['body' => 'required|string|max:2000'], attributes: ['body' => 'catatan']);
        $task->log($request->user(), 'catatan', $data['body']);
        Notice::send([$task->assignee_id, $project->manager_id], $request->user(), 'tugas', "Catatan baru di $task->title", $data['body'], $task->url(), $project);

        return back()->with('message', 'Catatan ditambahkan.');
    }
}
