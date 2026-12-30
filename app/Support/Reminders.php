<?php

namespace App\Support;

use App\Enums\ApprovalStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Approval;
use App\Models\CalendarEvent;
use App\Models\Notice;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;

/** Kabar karena waktu berlalu, bukan karena tindakan seseorang. Dibuat terjadwal (routes/console.php) dan saat orangnya membuka aplikasi. */
class Reminders
{
    /** Yang boleh dimatikan sendiri di halaman Pengaturan. email: salinan semua notifikasi ke email. */
    public const ALERTS = ['rangkuman', 'tenggat', 'beban', 'email'];

    public static function run(User $user): void
    {
        // Yang jatuh di akhir pekan dan libur nasional menyusul di hari kerja berikutnya.
        if (! Workload::isWorkday(today())) {
            return;
        }
        // Setiap halaman disegarkan tiap 15 detik, jadi cukup diperiksa sekali per menit.
        if (! Cache::add("tenggat:$user->id", true, 60)) {
            return;
        }
        $on = fn (string $alert) => ! in_array($alert, $user->muted_alerts ?? [], true);
        if ($on('tenggat')) {
            self::deadlines($user);
        }
        self::quietTasks($user);
        self::meetings($user);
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

    /** Tugas terbuka milik pengguna yang tenggatnya paling lama dua hari kerja lagi, dan tugas timnya yang sudah lewat tenggat. Satu kali per tugas dan tenggat. */
    private static function deadlines(User $user): void
    {
        $known = Notice::where('user_id', $user->id)->where('kind', 'tenggat')->get(['title', 'body', 'url'])->map(fn (Notice $n) => "$n->title|$n->body|$n->url")->flip();
        $rows = Task::open()->where(fn ($q) => $q
            ->where(fn ($own) => $own->where('assignee_id', $user->id)->where('due_date', '<=', Workload::days(3)->last())->whereHas('project', fn ($p) => $p->visibleTo($user)))
            ->orWhere(fn ($team) => $team->where('due_date', '<', today())->whereHas('project', fn ($p) => $p->where('manager_id', $user->id))))
            ->with(['project', 'assignee'])->get()
            ->map(fn (Task $t) => self::row($user, $t->project, 'tenggat',
                ($t->assignee_id !== $user->id ? 'Task tim overdue: ' : ($t->due_date->lt(today()) ? 'Overdue: ' : 'Deadline dekat: ')).$t->title,
                ($t->assignee_id !== $user->id ? "{$t->assignee->name}, " : '')."{$t->project->name}, deadline {$t->due_date->translatedFormat('j M Y')}",
                $t->url()))
            ->reject(fn (array $row) => $known->has("{$row['title']}|{$row['body']}|{$row['url']}"));
        Notice::insert($rows->values()->all());
    }

    /** Tugas yang sedang dikerjakan tetapi lama tanpa kabar, diingatkan sekali seminggu. Pengingat lama dianggap terbaca begitu kabarnya ada. */
    private static function quietTasks(User $user): void
    {
        $tasks = Task::open()->where('assignee_id', $user->id)->whereHas('project', fn ($p) => $p->visibleTo($user))->where('tasks.status', TaskStatus::Berjalan)
            ->with('project')->withMax(Task::news(), 'created_at')->get()->filter(fn (Task $t) => $t->quietDays());
        $sent = fn () => Notice::where('user_id', $user->id)->where('title', 'like', 'Beri kabar: %');
        $recent = $sent()->where('created_at', '>', now()->subDays(config('projectx.news_days')))->pluck('url');
        $due = $tasks->reject(fn (Task $t) => $recent->contains($t->url()));
        $sent()->whereNull('read_at')->where(fn ($q) => $q->whereNotIn('url', $tasks->map->url())->orWhereIn('url', $due->map->url()))->update(['read_at' => now()]);
        Notice::insert($due->map(fn (Task $t) => self::row($user, $t->project, 'tugas', "Beri kabar: $t->title",
            "{$t->project->name}, belum ada kabar {$t->quietDays()} hari. Tulis catatan singkat tentang progress-nya.", $t->url()))->values()->all());
    }

    /**
     * Meeting yang diikuti pengguna, diingatkan di hari kerja sebelumnya, atau di harinya bila terlewat. Satu kali per meeting dan waktunya.
     * Yang dibuat hari ini dilewati, karena undangannya baru saja masuk.
     */
    private static function meetings(User $user): void
    {
        $events = CalendarEvent::where('type', 'meeting')->whereHas('attendees', fn ($q) => $q->whereKey($user->id))
            ->where('starts_at', '>', now())->whereDate('starts_at', '<=', Workload::days(2)->last())->where('created_at', '<', today())
            ->with('project')->get();
        if ($events->isEmpty()) {
            return;
        }
        $known = Notice::where('user_id', $user->id)->where('title', 'like', 'Pengingat meeting: %')->get(['title', 'body'])->map(fn (Notice $n) => "$n->title|$n->body")->flip();
        $rows = $events->map(fn (CalendarEvent $e) => self::row($user, $e->project, 'meeting', "Pengingat meeting: $e->title",
            ($e->project ? "{$e->project->name}, " : '').$e->when(), $e->urlFor($user)))
            ->reject(fn (array $row) => $known->has("{$row['title']}|{$row['body']}"));
        Notice::insert($rows->values()->all());
    }

    /** Rangkuman tugas sendiri, di hari kerja pertama setiap minggu. */
    private static function weekAhead(User $user): void
    {
        for ($first = today()->startOfWeek(); ! Workload::isWorkday($first); $first->addDay());
        if (! today()->equalTo($first) || Notice::where('user_id', $user->id)->where('title', 'like', 'Weekly digest: %')->where('created_at', '>=', today())->exists()) {
            return;
        }
        $tasks = Task::open()->where('assignee_id', $user->id)->whereHas('project', fn ($p) => $p->visibleTo($user))->where('due_date', '<=', today()->endOfWeek())->with('project')->orderBy('due_date')->get();
        if ($tasks->isEmpty()) {
            return;
        }
        $late = $tasks->filter(fn (Task $t) => $t->due_date->lt(today()))->count();
        Notice::insert([['project_id' => null] + self::row($user, $tasks[0]->project, 'tenggat', "Weekly digest: {$tasks->count()} task perlu selesai",
            ($late ? "$late sudah overdue. " : '').'Yang pertama: '.$tasks[0]->title, '/tugas')]);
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
        $sent = Notice::where('user_id', $user->id)->where('title', 'like', 'Over capacity: %')->where('created_at', '>', now()->subDays(7))->pluck('title');
        $rows = [];
        foreach (Workload::hours($people, Workload::days(5)) as $id => $hours) {
            $person = $people->find($id);
            $title = "Over capacity: $person->name";
            if (array_sum($hours) > $person->weekly_hours && ! $sent->contains($title)) {
                $rows[] = ['user_id' => $user->id, 'project_id' => null, 'kind' => 'tugas', 'title' => $title,
                    'body' => round(array_sum($hours))." jam task untuk $person->weekly_hours jam kerja dalam lima hari kerja ke depan", 'url' => '/tim', 'created_at' => now(), 'updated_at' => now()];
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
        $known = Notice::where('user_id', $user->id)->whereIn('url', $tasks->map->url())->where('title', 'like', 'Blocked %')->get();
        $new = $tasks->reject(fn (Task $t) => $known->contains(fn (Notice $n) => $n->url === $t->url() && $n->created_at->gte($t->blocked_at)));
        Notice::insert($new->map(fn (Task $t) => self::row($user, $t->project, 'tugas', "Blocked $days hari: $t->title",
            "{$t->project->name}, {$t->assignee->name}, sejak {$t->blocked_at->translatedFormat('j M Y')}. $t->blocked_reason", $t->url()))->values()->all());
    }

    private static function row(User $user, ?Project $project, string $kind, string $title, string $body, string $url): array
    {
        return ['user_id' => $user->id, 'project_id' => $project?->id, 'kind' => $kind, 'title' => $title, 'body' => $body, 'url' => $url, 'created_at' => now(), 'updated_at' => now()];
    }
}
