<?php

namespace Tests\Feature;

use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\CalendarEvent;
use App\Models\Notice;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use App\Support\Reminders;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

class AccessTest extends TestCase
{
    /** Satu proyek di Bumi Karsa beserta orang dari setiap peran, di dalam dan di luar proyek. */
    private function cast(): array
    {
        $ours = $this->unit();
        $other = $this->unit('Kalla Aspal');
        $project = $this->project();
        $task = $this->task($project);

        return [$project, $task, [
            'kepala' => $this->user(Role::KepalaIct),
            'pengguna' => $this->user(Role::Pengguna, $ours),
            'pengguna lain' => $this->user(Role::Pengguna, $other),
            'manajer' => $project->manager,
            'manajer lain' => $this->user(Role::Manajer),
            'anggota' => $task->assignee,
            'anggota lain' => $this->user(Role::Anggota),
        ]];
    }

    /** Memastikan hanya nama yang disebut yang tidak ditolak. */
    private function assertOnly(array $allowed, array $people, callable $request): void
    {
        foreach ($people as $name => $person) {
            $status = $request($this->actingAs($person))->getStatusCode();
            $this->assertSame(in_array($name, $allowed), $status !== 403, "$name mendapat $status");
        }
    }

    public function test_guests_are_sent_to_login(): void
    {
        foreach (['/', '/proyek', '/proyek/1', '/tugas', '/kalender', '/persetujuan'] as $url) {
            $this->get($url)->assertRedirect('/masuk');
        }
    }

    public function test_who_sees_a_project(): void
    {
        [$project, , $people] = $this->cast();
        $allowed = ['kepala', 'pengguna', 'manajer', 'anggota'];

        foreach (['', '/timeline', '/meeting', '/tim', '/dokumen', '/feedback'] as $section) {
            $this->assertOnly($allowed, $people, fn ($as) => $as->get("/proyek/{$project->id}$section"));
        }
        $this->assertOnly($allowed, $people, fn ($as) => $as->get("/tugas/proyek/{$project->id}"));
        $this->get("/proyek/{$project->id}/lainnya")->assertNotFound();
        foreach ($people as $name => $person) {
            $this->assertSame(in_array($name, $allowed), Project::visibleTo($person)->exists(), $name);
        }
    }

    public function test_who_gives_feedback(): void
    {
        [$project, , $people] = $this->cast();
        $this->assertOnly(['kepala', 'pengguna', 'manajer', 'anggota'], $people,
            fn ($as) => $as->post("/proyek/{$project->id}/feedback", ['body' => 'Bagus']));
    }

    public function test_only_the_manager_runs_the_project(): void
    {
        [$project, $task, $people] = $this->cast();
        $base = "/proyek/{$project->id}";
        $expense = $project->expenses()->create(['user_id' => $project->manager_id, 'category' => 'Material', 'amount' => 1, 'spent_on' => today(), 'note' => 'Semen'])->id;
        $risk = $project->risks()->create(['title' => 'Hujan', 'likelihood' => 1, 'impact' => 1, 'mitigation' => 'Terpal', 'owner_id' => $project->manager_id])->id;
        $requests = [
            fn ($as) => $as->post("/tugas/proyek/{$project->id}"),
            fn ($as) => $as->put("/tugas/{$task->id}"),
            fn ($as) => $as->post("$base/tim"),
            fn ($as) => $as->post("$base/dokumen"),
            fn ($as) => $as->put("$base/anggaran"),
            fn ($as) => $as->post("$base/pengeluaran"),
            fn ($as) => $as->patch("$base/pengeluaran/$expense"),
            fn ($as) => $as->post("$base/risiko"),
            fn ($as) => $as->patch("$base/risiko/$risk"),
            fn ($as) => $as->post("$base/selesai"),
            fn ($as) => $as->post("$base/pengajuan"),
            fn ($as) => $as->patch("$base/tim/{$people['anggota']->id}"),
            fn ($as) => $as->delete("$base/tim/{$people['anggota']->id}"),
        ];
        foreach ($requests as $request) {
            $this->assertOnly(['manajer'], $people, $request);
        }

        // Manajer terakhir, karena setelah itu tugasnya sudah tidak ada.
        foreach (collect($people)->except('manajer') as $person) {
            $this->actingAs($person)->delete("/tugas/{$task->id}")->assertForbidden();
            $this->delete("$base/pengeluaran/$expense")->assertForbidden();
            $this->delete("$base/risiko/$risk")->assertForbidden();
        }
        $this->actingAs($people['manajer'])->delete("/tugas/{$task->id}")->assertRedirect();
        $this->assertModelMissing($task);
    }

    public function test_only_assignee_and_manager_change_task_status(): void
    {
        [$project, $task, $people] = $this->cast();
        $this->assertOnly(['manajer', 'anggota'], $people,
            fn ($as) => $as->patch("/tugas/{$task->id}/status", ['status' => 'berjalan']));
    }

    public function test_who_proposes_projects(): void
    {
        [, , $people] = $this->cast();
        $this->assertOnly(['kepala', 'manajer', 'manajer lain'], $people, fn ($as) => $as->post('/proyek'));
    }

    public function test_who_decides(): void
    {
        [$project, , $people] = $this->cast();
        $new = $this->approval($this->project(['status' => ProjectStatus::Diajukan]), ApprovalType::ProyekBaru);
        // Tanpa isian: yang berhak mendapat galat validasi, yang lain 403.
        foreach ([$this->approval($project, ApprovalType::Anggaran, '1500000'), $this->approval($project, ApprovalType::Status, 'ditunda'), $new] as $approval) {
            $this->assertOnly(['kepala'], $people, fn ($as) => $as->post("/persetujuan/{$approval->id}"));
        }
    }

    public function test_users_see_projects_for_their_unit_and_for_every_unit(): void
    {
        [$ours, $other] = [$this->unit(), $this->unit('Kalla Aspal')];
        $this->project(['name' => 'Unit sendiri']);
        $this->project(['name' => 'Semua unit', 'unit_id' => null]);
        $this->project(['name' => 'Unit lain', 'unit_id' => $other->id]);
        $this->project(['name' => 'Persiapan', 'status' => ProjectStatus::Persiapan]);
        // Usulan yang belum atau tidak jadi disetujui hanya urusan ICT.
        foreach ([ProjectStatus::Diajukan, ProjectStatus::Ditolak, ProjectStatus::Ditarik] as $status) {
            $this->project(['name' => $status->value, 'status' => $status]);
        }
        $names = fn (User $user) => Project::visibleTo($user)->orderBy('id')->pluck('name')->all();
        $this->assertSame(['Unit sendiri', 'Semua unit', 'Persiapan'], $names($this->user(Role::Pengguna, $ours)));
        $this->assertSame(['Semua unit', 'Unit lain'], $names($this->user(Role::Pengguna, $other)));
        $this->assertCount(7, $names($this->user(Role::KepalaIct)));
        $this->actingAs($this->user(Role::Pengguna, $other))->get('/proyek/'.Project::where('name', 'Semua unit')->value('id'))
            ->assertInertia(fn (Page $page) => $page->where('project.unit', 'Semua unit')->where('canManage', false));
    }

    public function test_general_events_are_for_the_department(): void
    {
        [, , $people] = $this->cast();
        $event = CalendarEvent::create(['created_by' => $people['kepala']->id, 'type' => 'event', 'title' => 'Pemeliharaan server', 'starts_at' => now(), 'ends_at' => now()->addHour()]);
        $this->actingAs($people['anggota'])->get('/kalender')->assertSee('Pemeliharaan server');
        $this->actingAs($people['pengguna'])->get('/kalender')->assertDontSee('Pemeliharaan server');
        $event->attendees()->attach($people['pengguna']);
        $this->get('/kalender')->assertSee('Pemeliharaan server');
    }

    public function test_who_withdraws_a_request(): void
    {
        [$project, , $people] = $this->cast();
        $can = fn ($approval) => array_keys(array_filter($people, fn ($p) => $p->can('withdraw', $approval)));
        $budget = $this->approval($project, ApprovalType::Anggaran, '5');
        $this->assertSame(['manajer'], $can($budget));

        // Pengaju sudah diganti: hanya manajer yang sekarang.
        $project->update(['manager_id' => $people['manajer lain']->id]);
        $this->assertSame(['manajer lain'], $can($budget->fresh()));
        $this->assertSame(['manajer lain'], $can($this->approval($project, ApprovalType::ProyekBaru)));
        $this->actingAs($people['kepala'])->delete("/persetujuan/{$budget->id}")->assertForbidden();
    }

    public function test_who_changes_the_manager_and_answers_feedback(): void
    {
        [$project, , $people] = $this->cast();
        $feedback = $project->feedback()->create(['author_id' => $people['kepala']->id, 'body' => 'Kapan?']);
        $this->assertOnly(['manajer'], $people, fn ($as) => $as->patch("/proyek/{$project->id}/feedback/{$feedback->id}"));
        $this->assertOnly(['kepala'], $people, fn ($as) => $as->patch("/proyek/{$project->id}/manajer"));

        // Pengajuan hanya lewat halaman draf, oleh manajernya.
        $this->assertOnly([], $people, fn ($as) => $as->post("/proyek/{$project->id}/draf/kirim"));
        $project->update(['status' => ProjectStatus::Ditolak]);
        $this->assertOnly(['manajer'], $people, fn ($as) => $as->post("/proyek/{$project->id}/draf/kirim"));
        $this->actingAs($people['manajer'])->post("/proyek/{$project->id}/pengajuan", ['type' => 'anggaran', 'new_value' => 5, 'reason' => 'x'])->assertForbidden();
    }

    public function test_who_creates_events(): void
    {
        [$project, , $people] = $this->cast();
        $event = ['type' => 'meeting', 'title' => 'Rapat', 'starts_at' => '2026-12-24T09:00', 'ends_at' => '2026-12-24T10:00'];

        $this->assertOnly(['kepala'], $people, fn ($as) => $as->post('/kalender', $event));
        $this->assertOnly(['kepala', 'manajer'], $people,
            fn ($as) => $as->post('/kalender', $event + ['project_id' => $project->id]));
    }

    public function test_only_the_creator_deletes_an_event(): void
    {
        [, , $people] = $this->cast();
        $event = CalendarEvent::create(['created_by' => $people['kepala']->id, 'type' => 'event', 'title' => 'X', 'starts_at' => now(), 'ends_at' => now()]);
        foreach ($people as $name => $person) {
            if ($name !== 'kepala') {
                $this->actingAs($person)->delete("/kalender/{$event->id}")->assertForbidden();
            }
        }
        $this->actingAs($people['kepala'])->delete("/kalender/{$event->id}")->assertRedirect();
        $this->assertModelMissing($event);
    }

    public function test_only_the_creator_changes_an_event_while_the_project_runs(): void
    {
        [$project, , $people] = $this->cast();
        $times = ['starts_at' => '2026-12-28T09:00', 'ends_at' => '2026-12-28T10:00'];
        $event = CalendarEvent::create(['created_by' => $people['manajer']->id, 'project_id' => $project->id, 'type' => 'meeting', 'title' => 'X'] + $times);
        $change = ['title' => 'Y'] + $times;

        $this->assertOnly(['manajer'], $people, fn ($as) => $as->patch("/kalender/{$event->id}", $change));

        $project->update(['status' => ProjectStatus::Selesai]);
        $this->actingAs($people['manajer'])->patch("/kalender/{$event->id}", $change)->assertForbidden();
        foreach (['', '/meeting'] as $section) {
            $this->get("/proyek/{$project->id}$section")->assertInertia(fn ($page) => $page->where('meetings.0.canUpdate', false));
        }
        $this->get('/kalender?bulan=2026-12')->assertInertia(fn ($page) => $page->where('events.0.canUpdate', false));
    }

    public function test_items_cannot_be_reached_through_another_project(): void
    {
        [$project] = $this->cast();
        $task = $this->task($project);
        $this->actingAs($this->project()->manager)->delete("/tugas/{$task->id}")->assertForbidden();
        $this->assertModelExists($task);
    }

    public function test_lists_hide_other_projects(): void
    {
        [$project, , $people] = $this->cast();
        $this->task($project, ['title' => 'Rahasia']);
        $this->approval($project, ApprovalType::Anggaran, '5');

        foreach (['/', '/proyek', '/tugas', '/kalender', '/persetujuan'] as $url) {
            $this->actingAs($people['pengguna lain'])->get($url)->assertOk()->assertDontSee('Rahasia')->assertDontSee('Gudang');
        }
    }

    public function test_hidden_tasks_only_show_as_a_number(): void
    {
        [$project, $task, $people] = $this->cast();
        $elsewhere = $this->project(['unit_id' => $this->unit('Kalla Aspal')->id, 'name' => 'Proyek Lain']);
        $this->task($elsewhere, ['assignee_id' => $task->assignee_id, 'title' => 'Rahasia']);

        $this->actingAs($people['pengguna'])->get('/tugas')->assertDontSee('Rahasia')->assertDontSee('Proyek Lain')
            ->assertInertia(fn (Page $page) => $page->where('people.0.id', $task->assignee_id)->where('people.0.hidden', 1)->where('people.0.active', 2));
    }

    public function test_finished_projects_are_read_only(): void
    {
        $project = $this->project(['status' => ProjectStatus::Selesai]);
        $task = $this->task($project, ['status' => TaskStatus::Selesai]);
        $this->actingAs($project->manager)->post("/tugas/proyek/{$project->id}")->assertForbidden();
        $this->actingAs($task->assignee)->patch("/tugas/{$task->id}/status", ['status' => 'belum'])->assertForbidden();
    }

    public function test_role_cannot_be_mass_assigned(): void
    {
        $this->assertNull((new User)->fill(['role' => 'kepala_ict'])->role);
    }

    public function test_a_removed_member_loses_their_finished_tasks(): void
    {
        $project = $this->project();
        $task = $this->task($project, ['status' => TaskStatus::Selesai]);
        $url = "/tugas/{$task->id}";
        $this->actingAs($project->manager)->delete("/proyek/{$project->id}/tim/{$task->assignee_id}")->assertSessionHasNoErrors();

        $this->actingAs($task->assignee)->patch("$url/status", ['status' => 'berjalan'])->assertForbidden();
        $this->post("$url/bukti")->assertForbidden();
        $this->post("$url/dokumen", ['name' => 'Kontrak', 'kind' => 'Lainnya', 'url' => 'https://contoh.id'])->assertForbidden();
        $this->assertSame(TaskStatus::Selesai, $task->fresh()->status);
    }

    public function test_project_meetings_cannot_be_deleted_once_the_project_stops(): void
    {
        $project = $this->project();
        $meeting = $this->meetingBy($project->manager, $project);
        foreach ([ProjectStatus::Ditunda, ProjectStatus::Selesai, ProjectStatus::Dibatalkan] as $status) {
            $project->update(['status' => $status]);
            $this->actingAs($project->manager)->delete("/kalender/{$meeting->id}")->assertForbidden();
        }
        $this->get("/proyek/{$project->id}/meeting")->assertInertia(fn (Page $page) => $page->where('meetings.0.canDelete', false));
        $this->assertModelExists($meeting);
    }

    public function test_the_new_manager_takes_over_the_meetings_of_the_old_one(): void
    {
        $project = $this->project();
        $old = $project->manager;
        $new = $this->user(Role::Manajer, $project->unit);
        $head = $this->user(Role::KepalaIct, $project->unit);
        [$moved, $cancelled] = [$this->meetingBy($old, $project), $this->meetingBy($old, $project)];
        $fromHead = $this->meetingBy($head, $project);
        $times = ['title' => 'Rapat', 'starts_at' => '2026-12-29T09:00', 'ends_at' => '2026-12-29T10:00'];
        $this->actingAs($head)->patch("/proyek/{$project->id}/manajer", ['manager_id' => $new->id])->assertSessionHasNoErrors();

        $this->actingAs($old)->patch("/kalender/{$moved->id}", $times)->assertForbidden();
        $this->delete("/kalender/{$moved->id}")->assertForbidden();
        $this->actingAs($new)->get("/proyek/{$project->id}/meeting")->assertInertia(fn (Page $page) => $page
            ->where('meetings', fn ($list) => $list->pluck('canUpdate', 'id')->all() === [$moved->id => true, $cancelled->id => true, $fromHead->id => false]));
        $this->patch("/kalender/{$moved->id}", $times)->assertSessionHasNoErrors()->assertRedirect();
        $this->assertSame('2026-12-29 09:00', $moved->fresh()->starts_at->format('Y-m-d H:i'));
        $this->delete("/kalender/{$cancelled->id}")->assertRedirect();
        $this->assertModelMissing($cancelled);
        // Kepala ICT masih boleh mengatur meetingnya sendiri, jadi tidak diambil alih.
        $this->delete("/kalender/{$fromHead->id}")->assertForbidden();
    }

    private function meetingBy(User $creator, Project $project): CalendarEvent
    {
        return CalendarEvent::create([
            'created_by' => $creator->id, 'project_id' => $project->id, 'type' => 'meeting', 'title' => 'Rapat',
            'starts_at' => '2026-12-28 09:00', 'ends_at' => '2026-12-28 10:00',
        ]);
    }

    /** Judul dan isi semua notifikasi orang ini. */
    private function inbox(User $user): string
    {
        return Notice::where('user_id', $user->id)->get()->map(fn (Notice $n) => "$n->title $n->body")->implode("\n");
    }

    public function test_someone_removed_from_the_team_learns_nothing_more_about_the_project(): void
    {
        $project = $this->project();
        $done = $this->task($project, ['status' => TaskStatus::Selesai, 'title' => 'Pasang rak']);
        $gone = $done->assignee;
        $upcoming = CalendarEvent::create(['project_id' => $project->id, 'created_by' => $project->manager_id, 'type' => 'meeting', 'title' => 'Rapat lanjutan', 'starts_at' => '2026-12-24 10:00', 'ends_at' => '2026-12-24 11:00']);
        $past = CalendarEvent::create(['project_id' => $project->id, 'created_by' => $project->manager_id, 'type' => 'meeting', 'title' => 'Rapat lalu', 'starts_at' => '2026-12-22 10:00', 'ends_at' => '2026-12-22 11:00']);
        $upcoming->attendees()->attach($gone);
        $past->attendees()->attach($gone);

        $this->actingAs($project->manager)->delete("/proyek/$project->id/tim/$gone->id")->assertSessionHasNoErrors();

        // Daftar hadir meeting yang sudah lewat tetap, yang akan datang dilepas.
        $this->assertSame([$past->id], DB::table('event_attendee')->where('user_id', $gone->id)->pluck('event_id')->all());
        $this->post("/tugas/$done->id/catatan", ['body' => 'Rahasia: vendor diganti'])->assertSessionHasNoErrors();
        $past->update(['minutes' => 'Ringkas', 'decisions' => 'Rahasia: anggaran naik', 'minutes_at' => now()]);
        $past->recordMinutes($project->manager);
        // Tugasnya dibuka lagi padahal dia sudah di luar tim.
        $done->update(['status' => TaskStatus::Berjalan, 'due_date' => '2026-12-24', 'planned_due_date' => '2026-12-24']);
        Cache::flush();
        Reminders::run($gone->fresh());

        $this->assertStringNotContainsString('Rahasia', $this->inbox($gone));
        $this->assertStringNotContainsString('Pasang rak', $this->inbox($gone));
        // Yang diundang tetap dikabari bahwa MoM-nya ada.
        $this->assertStringContainsString('MoM tersedia: Rapat lalu', $this->inbox($gone));
    }

    public function test_a_role_change_removes_notices_of_projects_that_are_no_longer_visible(): void
    {
        $head = $this->user(Role::KepalaIct);
        $head->forceFill(['manages_accounts' => true])->save();
        $project = $this->project(['unit_id' => $this->unit('Kalla Toyota')->id]);
        $member = $this->task($project)->assignee;
        Notice::send([$member], $project->manager, 'tugas', 'Rahasia: task baru', null, '/', $project);
        Notice::send([$member], $project->manager, 'tugas', 'Kabar umum', null, '/');
        Task::query()->update(['status' => TaskStatus::Selesai]);

        $this->actingAs($head)->patch("/akun/$member->id", [
            'name' => $member->name, 'email' => $member->email, 'role' => 'pengguna', 'unit_id' => $this->unit()->id, 'manages_accounts' => false,
        ])->assertSessionHasNoErrors();

        $this->assertSame('Kabar umum ', $this->inbox($member));
    }

    public function test_a_disabled_account_reads_nothing_from_an_error_page(): void
    {
        $project = $this->project(['name' => 'Proyek Rahasia']);
        $gone = $this->user(Role::KepalaIct);
        $gone->forceFill(['disabled_at' => now()])->save();
        config(['projectx.demo' => false]);

        $this->actingAs($gone)->post('/demo/masuk', ['email' => $gone->email])->assertNotFound()->assertDontSee($project->name)
            ->assertInertia(fn (Page $page) => $page->where('user', null)->where('running', []));
    }

    public function test_a_demoted_assignee_cannot_work_on_a_reopened_project(): void
    {
        // Perannya diturunkan saat proyeknya batal, jadi keanggotaan timnya tertinggal.
        $project = $this->project(['status' => ProjectStatus::Dibatalkan]);
        $task = $this->task($project);
        $task->assignee->forceFill(['role' => Role::Pengguna, 'unit_id' => $this->unit()->id])->save();
        $project->update(['status' => ProjectStatus::Berjalan]);
        $url = "/tugas/$task->id";

        $this->actingAs($task->assignee->fresh())->patch("$url/status", ['status' => 'selesai'])->assertForbidden();
        $this->post("$url/bukti")->assertForbidden();
        $this->post("$url/ceklis", ['title' => 'Cek'])->assertForbidden();
        $this->assertSame(TaskStatus::Berjalan, $task->fresh()->status);
    }

    public function test_a_former_head_loses_the_organisation_wide_events(): void
    {
        [$former, $current] = [$this->user(Role::KepalaIct), $this->user(Role::KepalaIct)];
        $event = CalendarEvent::create(['created_by' => $former->id, 'type' => 'event', 'title' => 'Town hall', 'starts_at' => '2026-12-28 10:00', 'ends_at' => '2026-12-28 11:00']);
        $this->assertFalse($current->can('update', $event));

        $former->forceFill(['role' => Role::Anggota])->save();

        $this->actingAs($former)->delete("/kalender/$event->id")->assertForbidden();
        // Acaranya tidak menjadi yatim: Kepala ICT yang sekarang mengurusnya.
        $this->actingAs($current)->delete("/kalender/$event->id")->assertSessionHasNoErrors();
        $this->assertModelMissing($event);
    }

    public function test_nothing_stays_readable_in_the_browser_after_logout(): void
    {
        $head = $this->user(Role::KepalaIct);
        $page = fn (string $url) => $this->get($url)->assertOk()->viewData('page');

        // Halaman masuk selalu membuang riwayat halaman milik orang sebelumnya.
        $this->assertTrue($page('/masuk')['clearHistory'] ?? false);
        $this->actingAs($head);
        $this->assertTrue($page('/proyek')['encryptHistory'] ?? false);
        $this->assertTrue($page('https://intranet.kalla.test/proyek')['encryptHistory'] ?? false);
        // Tanpa HTTPS browser tidak bisa mengenkripsi, dan memaksanya membuat halaman gagal dibuka.
        $this->assertFalse($page('http://intranet.kalla.test/proyek')['encryptHistory'] ?? false);
        $this->assertStringContainsString('no-store', $this->get('http://localhost/proyek')->headers->get('Cache-Control'));
    }
}
