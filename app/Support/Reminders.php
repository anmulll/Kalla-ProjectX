<?php

namespace App\Support;

use App\Enums\ApprovalStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Approval;
use App\Models\Notice;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;

/** Kabar karena waktu berlalu, bukan karena tindakan seseorang. Dibuat saat orangnya membuka aplikasi. */
class Reminders
{
    /** Peringatan yang boleh dimatikan sendiri di halaman Pengaturan. */
    public const ALERTS = ['rangkuman', 'tenggat', 'beban'];

    public static function run(User $user): void
    {
        // Setiap halaman disegarkan tiap 15 detik, jadi cukup diperiksa sekali per menit.
        if (! Cache::add("tenggat:$user->id", true, 60)) {
            return;
        }
        $on = fn (string $alert) => ! in_array($alert, $user->muted_alerts ?? [], true);
        if ($on('tenggat')) {
            self::deadlines($user);
        }
        self::quietTasks($user);
        if ($on('rangkuman')) {
            self::weekAhead($user);
        }
        if ($on('beban')) {
            self::overload($user);
        }
        if ($user->role === Role::KepalaIct) {
            self::waitingApprovals($user);
            self::blockedTasks($user);
        }
    }

    /** Tugas terbuka milik pengguna yang tenggatnya paling lama dua hari lagi, dan tugas timnya yang sudah lewat tenggat. Satu kali per tugas dan tenggat. */
    private static function deadlines(User $user): void
    {
        $known = Notice::where('user_id', $user->id)->where('kind', 'tenggat')->get(['title', 'body', 'url'])->map(fn (Notice $n) => "$n->title|$n->body|$n->url")->flip();
        $rows = Task::open()->where(fn ($q) => $q
            ->where(fn ($own) => $own->where('assignee_id', $user->id)->where('due_date', '<=', today()->addDays(2)))
            ->orWhere(fn ($team) => $team->where('due_date', '<', today())->whereHas('project', fn ($p) => $p->where('manager_id', $user->id))))
            ->with(['project', 'assignee'])->get()
            ->map(fn (Task $t) => self::row($user, $t->project, 'tenggat',
                ($t->assignee_id !== $user->id ? 'Tugas tim lewat tenggat: ' : ($t->due_date->lt(today()) ? 'Lewat tenggat: ' : 'Tenggat dekat: ')).$t->title,
                ($t->assignee_id !== $user->id ? "{$t->assignee->name}, " : '')."{$t->project->name}, tenggat {$t->due_date->translatedFormat('j M Y')}",
                $t->url()))
            ->reject(fn (array $row) => $known->has("{$row['title']}|{$row['body']}|{$row['url']}"));
        Notice::insert($rows->values()->all());
    }

    /** Tugas yang sedang dikerjakan tetapi lama tanpa kabar, diingatkan sekali seminggu. Pengingat lama dianggap terbaca begitu kabarnya ada. */
    private static function quietTasks(User $user): void
    {
        $tasks = Task::open()->where('assignee_id', $user->id)->where('tasks.status', TaskStatus::Berjalan)
            ->with('project')->withMax(Task::news(), 'created_at')->get()->filter(fn (Task $t) => $t->quietDays());
        $sent = fn () => Notice::where('user_id', $user->id)->where('title', 'like', 'Beri kabar: %');
        $recent = $sent()->where('created_at', '>', now()->subDays(config('projectx.news_days')))->pluck('url');
        $due = $tasks->reject(fn (Task $t) => $recent->contains($t->url()));
        $sent()->whereNull('read_at')->where(fn ($q) => $q->whereNotIn('url', $tasks->map->url())->orWhereIn('url', $due->map->url()))->update(['read_at' => now()]);
        Notice::insert($due->map(fn (Task $t) => self::row($user, $t->project, 'tugas', "Beri kabar: $t->title",
            "{$t->project->name}, belum ada kabar {$t->quietDays()} hari. Tulis catatan singkat tentang kemajuannya.", $t->url()))->values()->all());
    }

    /** Rangkuman tugas sendiri, setiap Senin. */
    private static function weekAhead(User $user): void
    {
        if (! today()->isMonday() || Notice::where('user_id', $user->id)->where('title', 'like', 'Rangkuman minggu ini: %')->where('created_at', '>=', today())->exists()) {
            return;
        }
        $tasks = Task::open()->where('assignee_id', $user->id)->where('due_date', '<=', today()->endOfWeek())->with('project')->orderBy('due_date')->get();
        if ($tasks->isEmpty()) {
            return;
        }
        $late = $tasks->filter(fn (Task $t) => $t->due_date->lt(today()))->count();
        Notice::insert([['project_id' => null] + self::row($user, $tasks[0]->project, 'tenggat', "Rangkuman minggu ini: {$tasks->count()} tugas perlu selesai",
            ($late ? "$late sudah lewat tenggat. " : '').'Yang pertama: '.$tasks[0]->title, '/tugas')]);
    }

    /** Orang yang jam tugasnya melebihi jam kerjanya dalam lima hari kerja ke depan. Ke manajer proyeknya dan Kepala ICT, sekali seminggu per orang. */
    private static function overload(User $user): void
    {
        if (! in_array($user->role, [Role::KepalaIct, Role::Manajer], true)) {
            return;
        }
        $mine = fn ($q) => $user->role === Role::KepalaIct ? $q : $q->where('manager_id', $user->id);
        $people = User::active()->whereHas('tasks', fn ($q) => $q->open()->whereNotNull('hours')->whereHas('project', $mine))->get();
        if ($people->isEmpty()) {
            return;
        }
        $sent = Notice::where('user_id', $user->id)->where('title', 'like', 'Beban melebihi jam kerja: %')->where('created_at', '>', now()->subDays(7))->pluck('title');
        $rows = [];
        foreach (Workload::hours($people, Workload::days(5)) as $id => $hours) {
            $person = $people->find($id);
            $title = "Beban melebihi jam kerja: $person->name";
            if (array_sum($hours) > $person->weekly_hours && ! $sent->contains($title)) {
                $rows[] = ['user_id' => $user->id, 'project_id' => null, 'kind' => 'tugas', 'title' => $title,
                    'body' => round(array_sum($hours))." jam tugas untuk $person->weekly_hours jam kerja dalam lima hari kerja ke depan", 'url' => '/tim', 'created_at' => now(), 'updated_at' => now()];
            }
        }
        Notice::insert($rows);
    }

    /** Pengajuan yang belum diputuskan, diingatkan setiap beberapa hari. */
    private static function waitingApprovals(User $user): void
    {
        $every = config('projectx.kpi.approval_days');
        $waiting = Approval::where('status', ApprovalStatus::Menunggu)->where('created_at', '<=', now()->subDays($every))
            ->with(['requester', 'project'])->get();
        foreach ($waiting as $approval) {
            $since = $approval->created_at;
            $days = intdiv((int) $since->diffInDays(now()), $every) * $every;
            $title = $approval->reminderTitle();
            $sent = fn () => Notice::where(['user_id' => $user->id, 'project_id' => $approval->project_id])->where('created_at', '>=', $since);
            if ($sent()->where('title', "$title $days hari")->doesntExist()) {
                $sent()->where('title', 'like', "$title%")->whereNull('read_at')->update(['read_at' => now()]);
                Notice::insert([self::row($user, $approval->project, 'pengajuan', "$title $days hari", "{$approval->project->name}, dari {$approval->requester->name}", '/persetujuan')]);
            }
        }
    }

    /** Tugas yang lama terhambat sampai ke Kepala ICT. Satu kali setiap kali terhambat. */
    private static function blockedTasks(User $user): void
    {
        $days = config('projectx.blocked_days');
        $tasks = Task::open()->where('tasks.status', TaskStatus::Terhambat)->whereDate('blocked_at', '<=', today()->subDays($days))
            ->with(['project', 'assignee'])->get();
        /** @var Collection<int, Notice> $known */
        $known = Notice::where('user_id', $user->id)->whereIn('url', $tasks->map->url())->where('title', 'like', 'Terhambat %')->get();
        $new = $tasks->reject(fn (Task $t) => $known->contains(fn (Notice $n) => $n->url === $t->url() && $n->created_at->gte($t->blocked_at)));
        Notice::insert($new->map(fn (Task $t) => self::row($user, $t->project, 'tugas', "Terhambat $days hari: $t->title",
            "{$t->project->name}, {$t->assignee->name}, sejak {$t->blocked_at->translatedFormat('j M Y')}. $t->blocked_reason", $t->url()))->values()->all());
    }

    private static function row(User $user, Project $project, string $kind, string $title, string $body, string $url): array
    {
        return ['user_id' => $user->id, 'project_id' => $project->id, 'kind' => $kind, 'title' => $title, 'body' => $body, 'url' => $url, 'created_at' => now(), 'updated_at' => now()];
    }
}
