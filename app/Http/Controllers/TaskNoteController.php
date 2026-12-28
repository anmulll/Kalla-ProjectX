<?php

namespace App\Http\Controllers;

use App\Enums\Role;
use App\Models\Notice;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class TaskNoteController extends Controller
{
    /** Semua orang ICT yang bisa melihat proyek boleh menulis. Pengguna menyampaikan pendapatnya lewat feedback proyek. */
    public function __invoke(Request $request, Project $project, Task $task): RedirectResponse
    {
        Gate::authorize('view', $project);
        abort_if($request->user()->role === Role::Pengguna, 403);
        $data = $request->validate(['body' => 'required|string|max:2000'], attributes: ['body' => 'catatan']);
        $task->log($request->user(), 'catatan', $data['body']);
        // Yang pernah menulis di sini ikut diberi tahu, supaya pertanyaan Kepala ICT tidak dijawab diam-diam.
        $writers = User::whereIn('id', $task->logs()->where('type', 'catatan')->select('user_id'))->get()->filter(fn (User $u) => $u->can('view', $project));
        Notice::send([$task->assignee_id, $project->manager_id, ...$writers], $request->user(), 'tugas', "Catatan baru di $task->title", $data['body'], $task->url(), $project);

        return back()->with('message', 'Catatan ditambahkan.');
    }
}
