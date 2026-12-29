<?php

namespace App\Http\Controllers;

use App\Enums\Role;
use App\Models\Notice;
use App\Models\Task;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class TaskNoteController extends Controller
{
    /** Semua orang ICT yang bisa melihat proyek boleh menulis. Pengguna menyampaikan pendapatnya lewat feedback proyek. */
    public function __invoke(Request $request, Task $task): RedirectResponse
    {
        $project = $task->project;
        Gate::authorize('view', $project);
        abort_if($request->user()->role === Role::Pengguna, 403);
        $data = $request->validate(['body' => 'required|string|max:2000'], attributes: ['body' => 'catatan']);
        $task->log($request->user(), 'catatan', $data['body']);
        // Yang pernah menulis di sini ikut diberi tahu, supaya pertanyaan Kepala ICT tidak dijawab diam-diam.
        $writers = User::whereIn('id', $task->logs()->where('type', 'catatan')->select('user_id'))->get()->filter(fn (User $u) => $u->can('view', $project));
        $mentioned = $project->mentioned($data['body']);
        Notice::send($mentioned, $request->user(), 'tugas', "{$request->user()->name} menyebut Anda di $task->title", $data['body'], $task->url(), $project);
        // Yang disebut cukup mendapat satu notifikasi.
        $others = collect([$task->assignee_id, $project->manager_id])->concat($writers->modelKeys())->diff($mentioned->modelKeys());
        Notice::send($others, $request->user(), 'tugas', "Catatan baru di $task->title", $data['body'], $task->url(), $project);

        return back()->with('message', 'Catatan ditambahkan.');
    }
}
