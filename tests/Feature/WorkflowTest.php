<?php

namespace Tests\Feature;

use App\Enums\ApprovalStatus;
use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Approval;
use App\Models\CalendarEvent;
use App\Models\Notice;
use App\Models\Project;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

class WorkflowTest extends TestCase
{
    public function test_login_logout_and_throttle(): void
    {
        $user = $this->user(Role::KepalaIct);
        $this->post('/masuk', ['email' => $user->email, 'password' => 'salah'])->assertSessionHasErrors('email');
        $this->assertGuest();
        $this->post('/masuk', ['email' => $user->email, 'password' => 'password'])->assertRedirect('/');
        $this->assertAuthenticatedAs($user);
        $this->post('/keluar')->assertRedirect('/masuk');
        $this->assertGuest();

        for ($i = 0; $i < 5; $i++) {
            $this->post('/masuk', ['email' => $user->email, 'password' => 'salah']);
        }
        $this->post('/masuk', ['email' => $user->email, 'password' => 'password'])->assertSessionHasErrors('email');
        $this->assertGuest();
    }

    public function test_manager_proposes_a_project_for_a_unit(): void
    {
        $manager = $this->user(Role::Manajer);
        $form = ['name' => 'Jembatan', 'start_date' => '2027-01-01', 'end_date' => '2027-06-01', 'budget' => 500, 'reason' => 'Perlu',
            'manager_id' => $this->user(Role::Manajer)->id, 'status' => 'berjalan'];
        $this->actingAs($manager)->post('/proyek', $form)->assertSessionHasErrors('unit_id');
        $this->post('/proyek', $form + ['unit_id' => 999])->assertSessionHasErrors('unit_id');
        $this->post('/proyek', $form + ['unit_id' => $this->unit()->id])->assertRedirect()->assertSessionHasNoErrors()->assertSessionHas('message', 'Proyek diajukan ke Kepala ICT.');

        $project = Project::sole();
        $this->assertSame([$manager->id, $this->unit()->id, ProjectStatus::Diajukan], [$project->manager_id, $project->unit_id, $project->status]);
        $this->assertTrue($project->members->contains($manager));
        $this->assertSame(ApprovalType::ProyekBaru, Approval::sole()->type);
    }

    public function test_a_project_by_the_head_is_approved_at_once(): void
    {
        $head = $this->user(Role::KepalaIct);
        $manager = $this->user(Role::Manajer);
        // unit_id 0: untuk semua unit.
        $form = ['name' => 'Jembatan', 'unit_id' => 0, 'start_date' => '2027-01-01', 'end_date' => '2027-06-01', 'budget' => 500, 'reason' => 'Perlu'];

        $this->actingAs($head)->post('/proyek', $form)->assertSessionHasErrors('manager_id');
        $this->post('/proyek', $form + ['manager_id' => $this->user(Role::Anggota)->id])->assertSessionHasErrors('manager_id');
        $this->post('/proyek', $form + ['manager_id' => $manager->id])->assertSessionHasNoErrors();

        $project = Project::sole();
        $this->assertSame([null, $manager->id, ProjectStatus::Persiapan], [$project->unit_id, $project->manager_id, $project->status]);
        $this->assertSame([ApprovalStatus::Disetujui, $head->id], [Approval::sole()->status, Approval::sole()->decided_by]);
        $this->assertSame(['Anda sekarang mengelola Jembatan'], Notice::where('user_id', $manager->id)->pluck('title')->all());
    }

    public function test_task_dates_stay_inside_the_project(): void
    {
        $project = $this->project();
        $form = ['phase' => 'Awal', 'title' => 'Ukur', 'assignee_id' => $project->manager_id, 'start_date' => '2026-12-05', 'due_date' => '2027-01-31'];
        $this->actingAs($project->manager)->post("/proyek/{$project->id}/tugas", $form)->assertSessionHasNoErrors();
        $this->post("/proyek/{$project->id}/tugas", ['due_date' => '2027-02-01'] + $form)->assertSessionHasErrors('due_date');
        $this->post("/proyek/{$project->id}/tugas", ['due_date' => '2026-12-04'] + $form)->assertSessionHasErrors('due_date');
        $this->post("/proyek/{$project->id}/tugas", ['start_date' => '2026-11-30'] + $form)->assertSessionHasErrors('start_date');
        $this->post("/proyek/{$project->id}/tugas", ['assignee_id' => $this->user(Role::Anggota)->id] + $form)->assertSessionHasErrors('assignee_id');
        $this->assertSame(1, $project->tasks()->count());
    }

    public function test_blocked_needs_a_reason_and_clears_it_afterwards(): void
    {
        $task = $this->task($project = $this->project());
        $url = "/proyek/{$project->id}/tugas/{$task->id}/status";
        $this->actingAs($task->assignee)->patch($url, ['status' => 'terhambat'])->assertSessionHasErrors('blocked_reason');
        $this->patch($url, ['status' => 'terhambat', 'blocked_reason' => 'Izin'])->assertSessionHasNoErrors();
        $this->assertSame('Izin', $task->fresh()->blocked_reason);
        $this->patch($url, ['status' => 'berjalan', 'blocked_reason' => 'Izin']);
        $this->assertNull($task->fresh()->blocked_reason);
    }

    public function test_member_with_open_tasks_or_manager_cannot_be_removed(): void
    {
        $task = $this->task($project = $this->project());
        $this->actingAs($project->manager)->delete("/proyek/{$project->id}/tim/{$task->assignee_id}")->assertSessionHasErrors('member');
        $this->delete("/proyek/{$project->id}/tim/{$project->manager_id}")->assertSessionHasErrors('member');
        $task->update(['status' => TaskStatus::Selesai]);
        $this->delete("/proyek/{$project->id}/tim/{$task->assignee_id}")->assertSessionHasNoErrors();
        $this->assertSame(1, $project->members()->count());
    }

    public function test_only_project_people_join_a_team(): void
    {
        $project = $this->project();
        $this->actingAs($project->manager);
        $this->post("/proyek/{$project->id}/tim", ['user_id' => $this->user(Role::KepalaIct)->id])->assertSessionHasErrors('user_id');
        $this->post("/proyek/{$project->id}/tim", ['user_id' => $this->user(Role::Anggota)->id])->assertSessionHasNoErrors();
    }

    public function test_a_member_has_a_role_per_project(): void
    {
        $project = $this->project();
        $person = $this->user(Role::Anggota);
        $team = "/proyek/{$project->id}/tim";
        $this->actingAs($project->manager)->post($team, ['user_id' => $person->id, 'duty' => 'Juru ukur'])->assertSessionHasNoErrors();
        // Manajer selalu paling depan.
        $this->get("/proyek/{$project->id}")->assertInertia(fn ($page) => $page
            ->where('project.team.0.role', 'Manajer proyek')->where('project.team.1.role', 'Juru ukur'));

        $this->patch("$team/{$person->id}", ['duty' => str_repeat('a', 61)])->assertSessionHasErrors('duty');
        $this->patch("$team/{$person->id}", ['duty' => ''])->assertSessionHasNoErrors();
        $this->get('/proyek')->assertInertia(fn ($page) => $page->where('projects.0.team.1.role', 'Anggota tim'));

        $outsider = $this->user(Role::Anggota);
        $this->patch("$team/{$outsider->id}", ['duty' => 'Juru ukur'])->assertNotFound();
    }

    public function test_project_completes_only_when_every_task_is_done(): void
    {
        $project = $this->project();
        $this->actingAs($project->manager)->post("/proyek/{$project->id}/selesai")->assertSessionHasErrors('project');
        $task = $this->task($project);
        $this->post("/proyek/{$project->id}/selesai")->assertSessionHasErrors('project');
        $task->update(['status' => TaskStatus::Selesai, 'checked_at' => now()]);
        $this->post("/proyek/{$project->id}/selesai", ['reason' => 'Siap dipakai'])->assertSessionHasNoErrors();
        $this->actingAs($this->user(Role::KepalaIct))->post('/persetujuan/'.$project->approvals()->sole()->id, ['approve' => true])->assertSessionHasNoErrors();
        $this->assertSame(ProjectStatus::Selesai, $project->fresh()->status);
    }

    public function test_change_requests(): void
    {
        $project = $this->project();
        $url = "/proyek/{$project->id}/pengajuan";
        $this->actingAs($project->manager);
        $this->post($url, ['type' => 'jadwal', 'new_value' => '2027-01-31', 'reason' => 'x'])->assertSessionHasErrors('new_value');
        $this->post($url, ['type' => 'anggaran', 'new_value' => '1000000', 'reason' => 'x'])->assertSessionHasErrors('new_value');
        $this->post($url, ['type' => 'proyek_baru', 'new_value' => '1', 'reason' => 'x'])->assertSessionHasErrors('type');
        $this->post($url, ['type' => 'jadwal', 'new_value' => '2027-02-10', 'reason' => 'Hujan'])->assertSessionHasNoErrors();
        $this->post($url, ['type' => 'jadwal', 'new_value' => '2027-02-20', 'reason' => 'Lagi'])->assertSessionHasErrors('type');
        $this->post($url, ['type' => 'anggaran', 'new_value' => '2000000', 'reason' => 'Harga'])->assertSessionHasNoErrors();

        $request = Approval::where('type', 'jadwal')->sole();
        $this->assertSame(['2027-01-31', '2027-02-10'], [$request->old_value, $request->new_value]);
    }

    public function test_deciding_through_the_page(): void
    {
        $project = $this->project();
        $approval = $this->approval($project, ApprovalType::Jadwal, '2027-02-05');
        $this->actingAs($this->user(Role::KepalaIct, $project->unit));
        $this->post("/persetujuan/{$approval->id}", ['approve' => false])->assertSessionHasErrors('note');
        $this->post("/persetujuan/{$approval->id}", ['approve' => true])->assertSessionHasNoErrors();
        $this->assertSame(ApprovalStatus::Disetujui, $approval->fresh()->status);
        $this->post("/persetujuan/{$approval->id}", ['approve' => false, 'note' => 'Tidak'])->assertSessionHasErrors('approval');
    }

    public function test_document_links_must_be_web_addresses(): void
    {
        $project = $this->project();
        $url = "/proyek/{$project->id}/dokumen";
        $this->actingAs($project->manager);
        foreach (['javascript:alert(1)', 'data:text/html,x', 'file:///c:/x'] as $bad) {
            $this->post($url, ['name' => 'X', 'kind' => 'Kontrak', 'url' => $bad])->assertSessionHasErrors('url');
        }
        $this->post($url, ['name' => 'X', 'kind' => 'Kontrak', 'url' => 'https://contoh.test/a'])->assertSessionHasNoErrors();
    }

    public function test_events(): void
    {
        $head = $this->user(Role::KepalaIct, $this->unit());
        $form = ['type' => 'meeting', 'title' => 'Rapat', 'starts_at' => '2026-12-24T09:00', 'ends_at' => '2026-12-24T08:00', 'attendees' => [$head->id]];
        $this->actingAs($head)->post('/kalender', $form)->assertSessionHasErrors('ends_at');
        $this->post('/kalender', ['ends_at' => '2026-12-24T10:00'] + $form)->assertSessionHasNoErrors();
        $this->assertSame('2026-12-24 09:00', CalendarEvent::sole()->starts_at->format('Y-m-d H:i'));
        $this->get('/kalender?bulan=2026-12')->assertSee('Rapat');
        $this->get('/kalender?bulan=2026-10')->assertOk()->assertDontSee('Rapat');
        $this->get('/kalender?bulan=ngawur')->assertOk();
    }

    public function test_a_meeting_can_be_rescheduled(): void
    {
        $project = $this->project();
        $manager = $project->manager;
        $guest = $this->user(Role::KepalaIct);
        $form = ['title' => 'Rapat', 'starts_at' => '2026-12-28T09:00', 'ends_at' => '2026-12-28T10:00', 'location' => 'Lantai 2'];
        $this->actingAs($manager)->post('/kalender', ['type' => 'meeting', 'project_id' => $project->id, 'attendees' => [$manager->id]] + $form);
        $url = '/kalender/'.CalendarEvent::sole()->id;

        $this->patch($url, ['ends_at' => '2026-12-28T08:00'] + $form)->assertSessionHasErrors('ends_at');
        // Proyek dan jenis yang ikut dikirim diabaikan.
        $this->patch($url, ['title' => 'Rapat baru', 'starts_at' => '2026-12-30T13:00', 'ends_at' => '2026-12-30T15:00', 'location' => '', 'attendees' => [$guest->id], 'type' => 'event', 'project_id' => null])
            ->assertSessionHasNoErrors();

        $this->get("/proyek/{$project->id}/meeting")->assertInertia(fn (Page $page) => $page
            ->has('meetings', 1)->where('meetings.0.title', 'Rapat baru')->where('meetings.0.start', '2026-12-30 13:00')
            ->where('meetings.0.end', '2026-12-30 15:00')->where('meetings.0.location', null)
            ->where('meetings.0.attendeeIds', [$guest->id])->where('meetings.0.canUpdate', true));
        $this->get('/kalender?bulan=2026-12')->assertInertia(fn (Page $page) => $page->where('events.0.canUpdate', true)->where('events.0.project.id', $project->id));
    }

    public function test_a_project_has_its_own_meeting_schedule(): void
    {
        $project = $this->project();
        $manager = $project->manager;
        $form = ['type' => 'meeting', 'project_id' => $project->id, 'attendees' => [$manager->id]];
        $this->actingAs($manager);
        foreach ([
            ['title' => 'Berikutnya', 'starts_at' => '2026-12-28T09:00', 'ends_at' => '2026-12-28T10:00'],
            ['title' => 'Kemarin', 'starts_at' => '2026-12-22T09:00', 'ends_at' => '2026-12-22T10:00'],
            ['title' => 'Kunjungan', 'type' => 'event', 'starts_at' => '2026-12-29T09:00', 'ends_at' => '2026-12-29T10:00'],
        ] as $meeting) {
            $this->post('/kalender', $meeting + $form)->assertSessionHasNoErrors();
        }
        $other = $this->project(['name' => 'Proyek lain', 'manager_id' => $manager->id]);
        $this->post('/kalender', ['title' => 'Rapat lain', 'project_id' => $other->id, 'starts_at' => '2026-12-28T09:00', 'ends_at' => '2026-12-28T10:00'] + $form)->assertSessionHasNoErrors();

        foreach (['', '/meeting'] as $section) {
            $this->get("/proyek/{$project->id}$section")->assertInertia(fn (Page $page) => $page
                ->where('meetings', fn ($list) => $list->pluck('past', 'title')->all() === ['Kemarin' => true, 'Berikutnya' => false])
                ->where('meetings.0.attendees', [$manager->name])->where('meetings.0.canDelete', true)
                ->where('canSchedule', true)->has('people.0'));
        }
        $this->actingAs($this->user(Role::Pengguna))->get("/proyek/{$project->id}/meeting")
            ->assertInertia(fn (Page $page) => $page->has('meetings', 2)->where('meetings.0.canDelete', false)->where('canSchedule', false)->has('people', 0));
    }

    public function test_guessing_many_accounts_from_one_address_is_stopped(): void
    {
        $member = $this->user(Role::Anggota, $this->unit());
        $try = fn (string $email, string $password = 'salah') => $this->post('/masuk', ['email' => $email, 'password' => $password]);
        for ($i = 0; $i < 30; $i++) {
            $try("orang$i@contoh.id")->assertSessionHasErrors(['email' => 'Email atau kata sandi salah.']);
        }
        $try($member->email, 'password')->assertSessionHasErrors('email');
        $this->assertGuest();

        $this->serverVariables = ['REMOTE_ADDR' => '10.0.0.9'];
        $try($member->email, 'password')->assertSessionHasNoErrors();
        $this->assertAuthenticatedAs($member);
    }

    public function test_a_proposal_needs_a_deadline_that_has_not_passed(): void
    {
        $this->actingAs($this->user(Role::Manajer, $this->unit()));
        $form = ['name' => 'Gudang', 'unit_id' => 0, 'start_date' => '2026-12-01', 'budget' => 1000, 'reason' => 'Perlu'];
        $this->post('/proyek', $form + ['end_date' => '2026-12-22'])->assertSessionHasErrors(['end_date' => 'Tenggat proyek tidak boleh sudah lewat.']);
        $this->assertSame(0, Project::count());
        $this->post('/proyek', $form + ['end_date' => '2026-12-23'])->assertSessionHasNoErrors();
    }
}
