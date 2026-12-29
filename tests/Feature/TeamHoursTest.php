<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Notice;
use App\Models\User;
use App\Support\Workload;
use Illuminate\Support\Facades\Cache;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** Jam kerja, prioritas, checklist, geser jadwal, dan halaman awal tiap peran. Hari ini Rabu, 23 Desember 2026. */
class TeamHoursTest extends TestCase
{
    public function test_hours_are_spread_over_working_days(): void
    {
        $this->travelTo('2026-12-16 09:00:00'); // Rabu di minggu tanpa libur, lihat juga HolidayTest.
        $project = $this->project();
        $load = fn (array $a) => Workload::spread($this->task($project, $a + ['status' => TaskStatus::Berjalan]), Workload::days(5));

        $this->assertSame(['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-21', '2026-12-22'], Workload::days(5)->all());
        // Senin sampai Jumat, 40 jam: 8 jam per hari, hanya sisa harinya yang terlihat.
        $this->assertEquals(['2026-12-16' => 8, '2026-12-17' => 8, '2026-12-18' => 8], $load(['start_date' => '2026-12-14', 'due_date' => '2026-12-18', 'hours' => 40]));
        // Melewati akhir pekan: Jumat dan Senin.
        $this->assertEquals(['2026-12-18' => 3, '2026-12-21' => 3], $load(['start_date' => '2026-12-18', 'due_date' => '2026-12-21', 'hours' => 6]));
        // Seluruhnya di akhir pekan: hari kerja berikutnya.
        $this->assertEquals(['2026-12-21' => 6], $load(['start_date' => '2026-12-19', 'due_date' => '2026-12-20', 'hours' => 6]));
        // Overdue: jatah satu hari, hari ini.
        $this->assertEquals(['2026-12-16' => 5], $load(['start_date' => '2026-12-07', 'due_date' => '2026-12-08', 'hours' => 10]));
        $this->assertSame([], $load(['start_date' => '2026-12-14', 'due_date' => '2026-12-18']));
        $this->assertSame([], $load(['start_date' => '2026-12-14', 'due_date' => '2026-12-18', 'hours' => 40, 'status' => TaskStatus::Selesai]));
    }

    public function test_team_page_counts_hidden_projects_without_naming_them(): void
    {
        $ours = $this->project();
        $task = $this->task($ours, ['start_date' => '2026-12-23', 'due_date' => '2026-12-23', 'hours' => 5]);
        $hidden = $this->project(['name' => 'Proyek Lain']);
        $this->task($hidden, ['assignee_id' => $task->assignee_id, 'title' => 'Rahasia', 'start_date' => '2026-12-23', 'due_date' => '2026-12-23', 'hours' => 4]);

        $page = $this->actingAs($ours->manager)->get('/tim')->assertOk()->assertDontSee('Rahasia')->viewData('page')['props'];
        $row = collect($page['people'])->firstWhere('id', $task->assignee_id);
        $this->assertEquals([9, 1, 1], [$row['booked'][0], $row['hidden'], count($row['tasks'])]);
        $this->assertNotContains($hidden->manager_id, array_column($page['people'], 'id'));
        $this->actingAs($this->user(Role::Pengguna))->get('/tim')->assertForbidden();
        $this->actingAs($this->user(Role::KepalaIct))->get('/tim')->assertInertia(fn (Page $p) => $p->has('people', 3)->where('canSetHours', true));
    }

    public function test_only_the_head_and_account_managers_set_working_hours(): void
    {
        $member = $this->user(Role::Anggota);
        $set = fn (User $by, mixed $hours) => $this->actingAs($by)->patch("/tim/$member->id/jam", ['weekly_hours' => $hours]);
        $set($this->user(Role::Manajer), 20)->assertForbidden();
        $set($this->user(Role::KepalaIct), 0)->assertSessionHasErrors('weekly_hours');
        $set($this->user(Role::KepalaIct), 20)->assertSessionHasNoErrors();
        $this->assertSame(20, $member->fresh()->weekly_hours);
        $this->assertDatabaseHas('account_logs', ['detail' => '40 jam menjadi 20 jam per minggu']);
    }

    public function test_dragging_a_task_follows_the_form_rules_and_can_be_undone(): void
    {
        $project = $this->project();
        $task = $this->task($project, ['title' => 'Rangka']);
        $move = fn (User $by, string $start, string $due) => $this->actingAs($by)->patch($task->url().'/jadwal', ['start_date' => $start, 'due_date' => $due]);

        $move($task->assignee, '2026-12-11', '2027-01-11')->assertForbidden();
        $move($project->manager, '2026-12-11', '2027-02-01')->assertSessionHasErrors('due_date');
        $move($project->manager, '2026-11-30', '2027-01-11')->assertSessionHasErrors('start_date');
        $response = $move($project->manager, '2026-12-11', '2027-01-11')->assertSessionHasNoErrors();
        $response->assertSessionHas('undo', ['url' => $task->url().'/jadwal', 'data' => ['start_date' => '2026-12-10', 'due_date' => '2027-01-10']]);
        $fresh = $task->fresh();
        // Tenggat rencananya tetap, jadi mundurnya tetap terlihat.
        $this->assertSame(['2026-12-11', '2027-01-11', '2027-01-10', 'Rangka'], [$fresh->start_date->toDateString(), $fresh->due_date->toDateString(), $fresh->planned_due_date->toDateString(), $fresh->title]);
        $this->assertDatabaseHas('notices', ['user_id' => $task->assignee_id, 'title' => 'Task diubah: Rangka']);

        $task->update(['status' => TaskStatus::Selesai]);
        $move($project->manager, '2026-12-11', '2027-01-12')->assertSessionHasErrors('due_date');
    }

    public function test_hours_and_priority_are_saved_and_kept_when_not_sent(): void
    {
        $project = $this->project();
        $task = $this->task($project);
        $form = ['phase' => 'Persiapan', 'title' => 'Survei lokasi', 'assignee_id' => $task->assignee_id, 'start_date' => '2026-12-10', 'due_date' => '2027-01-10'];
        $save = fn (array $more) => $this->actingAs($project->manager)->put($task->url(), $form + $more);

        $save(['hours' => 24, 'priority' => 'tinggi'])->assertSessionHasNoErrors();
        $save([])->assertSessionHasNoErrors();
        $this->assertSame([24, 'tinggi'], [$task->fresh()->hours, $task->fresh()->priority]);
        $save(['hours' => 0, 'priority' => 'darurat'])->assertSessionHasErrors(['hours', 'priority']);
        $save(['hours' => ''])->assertSessionHasNoErrors();
        $this->assertNull($task->fresh()->hours);
    }

    public function test_checklist_belongs_to_the_assignee_and_manager(): void
    {
        $task = $this->task($this->project());
        $other = $this->task($task->project);
        $this->actingAs($other->assignee)->post($task->url().'/ceklis', ['text' => 'Ukur lahan'])->assertForbidden();
        $this->actingAs($task->assignee)->post($task->url().'/ceklis', ['text' => 'Ukur lahan'])->assertSessionHasNoErrors();
        $item = $task->items()->sole();
        $this->patch($task->url()."/ceklis/$item->id", ['done' => true])->assertSessionHasNoErrors();
        $this->actingAs($task->project->manager)->patch($other->url()."/ceklis/$item->id", ['done' => false])->assertNotFound();
        $tasks = $this->get('/tugas')->viewData('page')['props']['people'];
        $row = collect($tasks)->flatMap->tasks->firstWhere('id', $task->id);
        $this->assertEquals([1, 1, 0], [$row['items'], $row['itemsDone'], $row['notes']]);

        $task->update(['status' => TaskStatus::Selesai]);
        $this->delete($task->url()."/ceklis/$item->id")->assertForbidden();
    }

    public function test_every_role_has_its_own_home(): void
    {
        $project = $this->project();
        $task = $this->task($project, ['hours' => 10]);
        $this->project(['name' => 'Milik lain', 'unit_id' => $this->unit('Kalla Aspal')->id]);
        $home = fn (User $u, int $projects) => $this->actingAs($u)->get('/')->assertOk()->assertInertia(fn (Page $p) => $p->component('home')->has('projects', $projects))->viewData('page')['props'];

        $home($this->user(Role::KepalaIct), 2);
        // Manajer hanya melihat proyek yang dikelolanya, anggota proyek yang diikutinya.
        $this->assertSame(0, $home($project->manager, 1)['unchecked']);
        $this->assertCount(1, $home($task->assignee, 1)['tasks']);
        // Wakil unit: tanpa beban kerja orang ICT.
        $props = $home($this->user(Role::Pengguna), 1);
        $this->assertArrayNotHasKey('people', $props);
        $this->assertArrayHasKey('feedback', $props);
        $this->get('/ringkasan')->assertInertia(fn (Page $p) => $p->component('dashboard'));
    }

    public function test_new_task_choices_only_list_managed_projects(): void
    {
        $project = $this->project();
        $this->task($project);
        $this->project(['name' => 'Milik lain']);
        $this->actingAs($project->manager)->getJson('/tugas/pilihan')->assertOk()->assertJsonCount(1)->assertJsonPath('0.name', 'Gudang')->assertJsonPath('0.phases', ['Persiapan']);
        $this->actingAs($this->user(Role::KepalaIct))->getJson('/tugas/pilihan')->assertExactJson([]);
        $this->actingAs($project->manager)->getJson('/cari?q=survei')->assertOk()->assertJsonPath('groups.1.items.0.title', 'Survei lokasi');
    }

    public function test_overload_and_monday_reminders_come_once(): void
    {
        $project = $this->project();
        $task = $this->task($project, ['start_date' => '2026-12-23', 'due_date' => '2026-12-29', 'hours' => 45]);
        $titles = function (User $u) {
            Cache::flush();
            $this->actingAs($u)->get('/notifikasi');

            return Notice::where('user_id', $u->id)->pluck('title')->all();
        };
        $over = "Over capacity: {$task->assignee->name}";
        $titles($project->manager);
        $this->assertSame([$over], $titles($project->manager));
        $this->assertNotContains($over, $titles($task->assignee));

        $this->travelTo('2026-12-28 08:00:00');
        $titles($task->assignee);
        $this->assertCount(1, array_filter($titles($task->assignee), fn ($t) => $t === 'Weekly digest: 1 task perlu selesai'));
    }
}
