<?php

namespace App\Http\Controllers;

use App\Enums\ApprovalStatus;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Approval;
use App\Models\Feedback;
use App\Models\Project;
use App\Models\Task;
use App\Models\TaskLog;
use App\Support\Curve;
use App\Support\Present;
use App\Support\Workload;
use Illuminate\Http\Request;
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
        $tasks = Task::forTimeline($projects->modelKeys())->get();

        $data = [
            'projects' => $projects->map(Present::project(...)),
            'tasks' => $tasks->map(fn (Task $t) => Present::scheduled($t, $user)),
            'activity' => Present::activity($tasks->modelKeys()),
            'busy' => self::busy($tasks->modelKeys()),
            'events' => Present::agenda($user),
            'curves' => Curve::progress($projects),
        ];

        // Hanya peran yang punya menu Approval. Yang paling lama menunggu di atas.
        if (in_array($user->role, [Role::KepalaIct, Role::Manajer], true)) {
            $data['waiting'] = Approval::where('status', ApprovalStatus::Menunggu)
                ->whereIn('project_id', Project::visibleTo($user)->select('id'))
                ->with(['project', 'requester'])->oldest()->orderBy('id')->get()
                ->map(fn (Approval $a) => [
                    'id' => $a->id,
                    'project' => $a->project->name,
                    'type' => ucfirst($a->type->label()),
                    'requester' => $a->requester->name,
                    'days' => (int) $a->created_at->startOfDay()->diffInDays(today()),
                ]);
        }

        // Wakil unit tidak melihat beban kerja orang ICT, tetapi melihat feedback-nya sendiri.
        if ($user->role === Role::Pengguna) {
            $data['feedback'] = Feedback::where('author_id', $user->id)->with('project')->latest('id')->limit(3)->get()->map(fn (Feedback $f) => [
                'id' => $f->id, 'body' => $f->body, 'reply' => $f->reply, 'project' => $f->project->name, 'projectId' => $f->project_id,
            ]);
        } else {
            $data['days'] = $days = Workload::days(10);
            // Daftar tugasnya sudah ada di 'tasks'.
            $data['people'] = Workload::of(TeamController::people($user)->get(), $user, $days, withTasks: false);
        }
        if ($user->role === Role::Manajer) {
            $data['unchecked'] = $tasks->filter(fn (Task $t) => $t->status === TaskStatus::Selesai && ! $t->checked_at)->count();
        }

        return Inertia::render('home', $data);
    }

    /** Jumlah catatan task per hari, tujuh hari terakhir. */
    private static function busy(array $taskIds): array
    {
        $perDay = TaskLog::whereIn('task_id', $taskIds)->where('created_at', '>=', today()->subDays(6))
            ->selectRaw('DATE(created_at) as day, COUNT(*) as n')->groupBy('day')->pluck('n', 'day');

        return collect(range(6, 0))->map(function (int $ago) use ($perDay) {
            $day = today()->subDays($ago)->toDateString();

            return ['date' => $day, 'count' => (int) ($perDay[$day] ?? 0)];
        })->all();
    }
}
