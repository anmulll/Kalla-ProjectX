<?php

namespace Tests\Feature;

use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\CalendarEvent;
use App\Models\Project;
use App\Models\User;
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
            'direksi' => $this->user(Role::Direksi),
            'pemantau' => $this->user(Role::Pemantau),
            'kepala' => $this->user(Role::KepalaUnit, $ours),
            'kepala lain' => $this->user(Role::KepalaUnit, $other),
            'manajer' => $project->manager,
            'manajer lain' => $this->user(Role::Manajer, $ours),
            'anggota' => $task->assignee,
            'anggota lain' => $this->user(Role::Anggota, $ours),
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
        $allowed = ['direksi', 'pemantau', 'kepala', 'manajer', 'anggota'];

        foreach (['', '/timeline', '/tugas', '/meeting', '/tim', '/dokumen', '/feedback'] as $section) {
            $this->assertOnly($allowed, $people, fn ($as) => $as->get("/proyek/{$project->id}$section"));
        }
        $this->get("/proyek/{$project->id}/lainnya")->assertNotFound();
        foreach ($people as $name => $person) {
            $this->assertSame(in_array($name, $allowed), Project::visibleTo($person)->exists(), $name);
        }
    }

    public function test_who_gives_feedback(): void
    {
        [$project, , $people] = $this->cast();
        $this->assertOnly(['direksi', 'pemantau', 'kepala', 'manajer', 'anggota'], $people,
            fn ($as) => $as->post("/proyek/{$project->id}/feedback", ['body' => 'Bagus']));
    }

    public function test_only_the_manager_runs_the_project(): void
    {
        [$project, $task, $people] = $this->cast();
        $base = "/proyek/{$project->id}";
        $expense = $project->expenses()->create(['user_id' => $project->manager_id, 'category' => 'Material', 'amount' => 1, 'spent_on' => today(), 'note' => 'Semen'])->id;
        $risk = $project->risks()->create(['title' => 'Hujan', 'likelihood' => 1, 'impact' => 1, 'mitigation' => 'Terpal', 'owner_id' => $project->manager_id])->id;
        $requests = [
            fn ($as) => $as->post("$base/tugas"),
            fn ($as) => $as->put("$base/tugas/{$task->id}"),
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
            $this->actingAs($person)->delete("$base/tugas/{$task->id}")->assertForbidden();
            $this->delete("$base/pengeluaran/$expense")->assertForbidden();
            $this->delete("$base/risiko/$risk")->assertForbidden();
        }
        $this->actingAs($people['manajer'])->delete("$base/tugas/{$task->id}")->assertRedirect();
        $this->assertModelMissing($task);
    }

    public function test_only_assignee_and_manager_change_task_status(): void
    {
        [$project, $task, $people] = $this->cast();
        $this->assertOnly(['manajer', 'anggota'], $people,
            fn ($as) => $as->patch("/proyek/{$project->id}/tugas/{$task->id}/status", ['status' => 'berjalan']));
    }

    public function test_who_proposes_projects(): void
    {
        [, , $people] = $this->cast();
        $this->assertOnly(['kepala', 'kepala lain', 'manajer', 'manajer lain'], $people, fn ($as) => $as->post('/proyek'));
    }

    public function test_who_decides(): void
    {
        [$project, , $people] = $this->cast();
        $change = $this->approval($project, ApprovalType::Anggaran, '1500000');
        // Tanpa isian: yang berhak mendapat galat validasi, yang lain 403.
        $this->assertOnly(['kepala'], $people, fn ($as) => $as->post("/persetujuan/{$change->id}"));

        // Setelah Kepala Unit setuju, giliran Direksi saja.
        $change->decide($people['kepala'], true, null);
        $this->assertOnly(['direksi'], $people, fn ($as) => $as->post("/persetujuan/{$change->id}"));

        $new = $this->approval($this->project(['status' => ProjectStatus::Diajukan]), ApprovalType::ProyekBaru);
        $this->assertOnly(['kepala'], $people, fn ($as) => $as->post("/persetujuan/{$new->id}"));
        $own = $new->project->approvals()->create(['requested_by' => $people['kepala']->id] + $new->only('type', 'reason', 'status'));
        $this->assertOnly(['direksi'], $people, fn ($as) => $as->post("/persetujuan/{$own->id}"));

        $status = $this->approval($project, ApprovalType::Status, 'ditunda');
        $this->assertOnly(['direksi'], $people, fn ($as) => $as->post("/persetujuan/{$status->id}"));
    }

    public function test_nobody_decides_their_own_request(): void
    {
        [$project, , $people] = $this->cast();
        $approval = $this->approval($project, ApprovalType::Jadwal, '2027-02-10');
        $promoted = $people['manajer'];

        // Manajer yang naik menjadi Kepala Unit: Direksi menggantikannya.
        $promoted->forceFill(['role' => Role::KepalaUnit])->save();
        $this->assertOnly(['direksi'], $people, fn ($as) => $as->post("/persetujuan/{$approval->id}"));
        // Menjadi Direksi: Kepala Unit yang memutuskan.
        $promoted->forceFill(['role' => Role::Direksi])->save();
        $this->assertOnly(['kepala'], $people, fn ($as) => $as->post("/persetujuan/{$approval->id}"));
        $approval->update(['endorsed_by' => $people['kepala']->id]);
        $this->assertOnly(['direksi'], $people, fn ($as) => $as->post("/persetujuan/{$approval->id}"));
    }

    public function test_who_withdraws_a_request(): void
    {
        [$project, , $people] = $this->cast();
        $can = fn ($approval) => array_keys(array_filter($people, fn ($p) => $p->can('withdraw', $approval)));
        $budget = $this->approval($project, ApprovalType::Anggaran, '5');
        $this->assertSame(['manajer'], $can($budget));

        // Pengaju sudah diganti: manajer yang sekarang juga boleh, kecuali untuk proyek baru.
        $project->update(['manager_id' => $people['manajer lain']->id]);
        $this->assertSame(['manajer', 'manajer lain'], $can($budget->fresh()));
        $this->assertSame(['manajer lain'], $can($this->approval($project, ApprovalType::ProyekBaru)));
        $this->actingAs($people['kepala'])->delete("/persetujuan/{$budget->id}")->assertForbidden();
    }

    public function test_who_changes_the_manager_and_answers_feedback(): void
    {
        [$project, , $people] = $this->cast();
        $feedback = $project->feedback()->create(['author_id' => $people['direksi']->id, 'body' => 'Kapan?']);
        $this->assertOnly(['manajer'], $people, fn ($as) => $as->patch("/proyek/{$project->id}/feedback/{$feedback->id}"));
        $this->assertOnly(['kepala'], $people, fn ($as) => $as->patch("/proyek/{$project->id}/manajer"));

        $project->update(['status' => ProjectStatus::Ditolak]);
        $this->assertOnly(['kepala', 'manajer'], $people, fn ($as) => $as->post("/proyek/{$project->id}/ajukan-ulang"));
        $project->update(['status' => ProjectStatus::Berjalan]);
        $this->assertOnly([], $people, fn ($as) => $as->post("/proyek/{$project->id}/ajukan-ulang"));
    }

    public function test_who_creates_events(): void
    {
        [$project, , $people] = $this->cast();
        $event = ['type' => 'meeting', 'title' => 'Rapat', 'starts_at' => '2026-12-24T09:00', 'ends_at' => '2026-12-24T10:00'];

        $this->assertOnly(['direksi', 'kepala', 'kepala lain'], $people, fn ($as) => $as->post('/kalender', $event));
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
        $mine = $this->project(['manager_id' => $project->manager_id]);
        $task = $this->task($project);
        $this->actingAs($project->manager)->delete("/proyek/{$mine->id}/tugas/{$task->id}")->assertNotFound();
        $this->assertModelExists($task);
    }

    public function test_lists_hide_other_projects(): void
    {
        [$project, , $people] = $this->cast();
        $this->task($project, ['title' => 'Rahasia']);
        $this->approval($project, ApprovalType::Anggaran, '5');

        foreach (['/', '/proyek', '/tugas', '/kalender', '/persetujuan'] as $url) {
            $this->actingAs($people['kepala lain'])->get($url)->assertOk()->assertDontSee('Rahasia')->assertDontSee('Gudang');
        }
    }

    public function test_hidden_tasks_only_show_as_a_number(): void
    {
        [$project, $task, $people] = $this->cast();
        $elsewhere = $this->project(['unit_id' => $this->unit('Kalla Aspal')->id, 'name' => 'Proyek Lain']);
        $this->task($elsewhere, ['assignee_id' => $task->assignee_id, 'title' => 'Rahasia']);

        $this->actingAs($people['kepala'])->get('/tugas')->assertDontSee('Rahasia')->assertDontSee('Proyek Lain')
            ->assertInertia(fn (Page $page) => $page->where('people.0.id', $task->assignee_id)->where('people.0.hidden', 1)->where('people.0.active', 2));
    }

    public function test_finished_projects_are_read_only(): void
    {
        $project = $this->project(['status' => ProjectStatus::Selesai]);
        $task = $this->task($project, ['status' => TaskStatus::Selesai]);
        $this->actingAs($project->manager)->post("/proyek/{$project->id}/tugas")->assertForbidden();
        $this->actingAs($task->assignee)->patch("/proyek/{$project->id}/tugas/{$task->id}/status", ['status' => 'belum'])->assertForbidden();
    }

    public function test_role_cannot_be_mass_assigned(): void
    {
        $this->assertNull((new User)->fill(['role' => 'direksi'])->role);
    }

    public function test_a_removed_member_loses_their_finished_tasks(): void
    {
        $project = $this->project();
        $task = $this->task($project, ['status' => TaskStatus::Selesai]);
        $url = "/proyek/{$project->id}/tugas/{$task->id}";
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
        $head = $this->user(Role::KepalaUnit, $project->unit);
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
        // Kepala Unit masih boleh mengatur meetingnya sendiri, jadi tidak diambil alih.
        $this->delete("/kalender/{$fromHead->id}")->assertForbidden();
    }

    private function meetingBy(User $creator, Project $project): CalendarEvent
    {
        return CalendarEvent::create([
            'created_by' => $creator->id, 'project_id' => $project->id, 'type' => 'meeting', 'title' => 'Rapat',
            'starts_at' => '2026-12-28 09:00', 'ends_at' => '2026-12-28 10:00',
        ]);
    }
}
