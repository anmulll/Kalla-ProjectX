<?php

namespace App\Http\Controllers;

use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Feedback;
use App\Models\Project;
use App\Models\Task;
use App\Support\Present;
use App\Support\Workload;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Inertia\Inertia;
use Inertia\Response;

/** Beranda semua peran: susunannya satu, isinya disaring menurut peran. */
class HomeController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $user = $request->user();
        // Manajer melihat proyek yang dikelolanya, peran lain semua yang boleh dilihatnya.
        $visible = $user->role === Role::Manajer ? Project::where('manager_id', $user->id) : Project::visibleTo($user);
        $projects = $visible->where('status', ProjectStatus::Berjalan)->withHealth()->with(['unit', 'manager', 'members'])->orderBy('start_date')->get();
        $tasks = Task::whereIn('project_id', $projects->modelKeys())->with(['project.members', 'assignee', 'dependencies'])
            ->withCount(Task::cardCounts())->withMax(Task::news(), 'created_at')->orderBy('start_date')->orderBy('id')->get();

        $data = [
            'projects' => $projects->map(Present::project(...)),
            'tasks' => $tasks->map(fn (Task $t) => Present::task($t, $user) + ['from' => $t->project->start_date->toDateString(), 'to' => $t->project->end_date->toDateString()]),
            'activity' => Present::activity($tasks->modelKeys()),
        ];

        // Wakil unit tidak melihat beban kerja orang ICT, tetapi melihat feedback-nya sendiri.
        if ($user->role === Role::Pengguna) {
            $data['feedback'] = Feedback::where('author_id', $user->id)->with('project')->latest('id')->limit(3)->get()->map(fn (Feedback $f) => [
                'id' => $f->id, 'body' => $f->body, 'reply' => $f->reply, 'project' => $f->project->name, 'projectId' => $f->project_id,
            ]);
        } else {
            $data['days'] = $days = Workload::days(10);
            // Daftar tugasnya sudah ada di 'tasks'.
            $data['people'] = Workload::of(TeamController::people($user)->get(), $user, $days)->map(fn (array $p) => Arr::except($p, 'tasks'));
        }
        if ($user->role === Role::Manajer) {
            $data['unchecked'] = $tasks->filter(fn (Task $t) => $t->status === TaskStatus::Selesai && ! $t->checked_at)->count();
        }

        return Inertia::render('home', $data);
    }
}
