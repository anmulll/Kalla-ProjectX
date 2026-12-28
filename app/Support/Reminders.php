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
    public static function run(User $user): void
    {
        // Setiap halaman disegarkan tiap 15 detik, jadi cukup diperiksa sekali per menit.
        if (! Cache::add("tenggat:$user->id", true, 60)) {
            return;
        }
        self::deadlines($user);
        self::quietTasks($user);
        if (in_array($user->role, [Role::KepalaUnit, Role::Direksi], true)) {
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

    /** Pengajuan yang giliran pengguna ini, diingatkan setiap beberapa hari sejak sampai di tahapnya. */
    private static function waitingApprovals(User $user): void
    {
        $every = config('projectx.kpi.approval_days');
        $waiting = Approval::where('status', ApprovalStatus::Menunggu)->where('created_at', '<=', now()->subDays($every))
            ->whereIn('project_id', Project::visibleTo($user)->select('id'))->with(['requester', 'project.unit.heads'])->get()
            ->filter(fn (Approval $a) => $user->can('decide', $a));
        foreach ($waiting as $approval) {
            $since = $approval->endorsed_at ?? $approval->created_at;
            $days = intdiv((int) $since->diffInDays(now()), $every) * $every;
            if ($days === 0) {
                continue;
            }
            $title = $approval->reminderTitle();
            $sent = fn () => Notice::where(['user_id' => $user->id, 'project_id' => $approval->project_id])->where('created_at', '>=', $since);
            if ($sent()->where('title', "$title $days hari")->doesntExist()) {
                $sent()->where('title', 'like', "$title%")->whereNull('read_at')->update(['read_at' => now()]);
                Notice::insert([self::row($user, $approval->project, 'pengajuan', "$title $days hari", "{$approval->project->name}, dari {$approval->requester->name}", '/persetujuan')]);
            }
        }
    }

    /** Tugas yang lama terhambat sampai ke Kepala Unit, lalu ke Direksi. Satu kali setiap kali terhambat. */
    private static function blockedTasks(User $user): void
    {
        $days = config('projectx.blocked_days')[$user->role->value];
        $tasks = Task::open()->where('tasks.status', TaskStatus::Terhambat)->whereDate('blocked_at', '<=', today()->subDays($days))
            ->whereHas('project', fn ($q) => $q->visibleTo($user))->with(['project', 'assignee'])->get();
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
