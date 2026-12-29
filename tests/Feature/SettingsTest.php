<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\Notice;
use App\Support\Reminders;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** Halaman Pengaturan. Hari ini Rabu, 23 Desember 2026. */
class SettingsTest extends TestCase
{
    public function test_a_muted_alert_is_not_sent(): void
    {
        $task = $this->task($this->project(), ['start_date' => '2026-12-21', 'due_date' => '2026-12-22']);

        $this->actingAs($task->assignee)->put('/pengaturan/peringatan', ['alerts' => ['rangkuman', 'beban', 'email']])->assertSessionHasNoErrors();
        $this->assertSame(['tenggat'], $task->assignee->fresh()->muted_alerts);

        Notice::query()->delete();
        cache()->flush();
        Reminders::run($task->assignee->fresh());
        $this->assertDatabaseMissing('notices', ['user_id' => $task->assignee_id, 'kind' => 'tenggat']);
    }

    public function test_only_the_head_and_account_managers_change_the_workspace(): void
    {
        $project = $this->project();
        $this->actingAs($project->manager)->get('/pengaturan')->assertInertia(fn (Page $p) => $p->where('canAdmin', false)->has('members', 0));
        $this->put('/pengaturan', ['workspace' => 'Lain', 'week_start' => 0])->assertForbidden();
        $this->patch("/pengaturan/proyek/$project->id/warna", ['color' => 3])->assertForbidden();

        $this->actingAs($this->user(Role::KepalaIct))->put('/pengaturan', ['workspace' => 'ICT Kalla', 'week_start' => 0])->assertSessionHasNoErrors();
        $this->patch("/pengaturan/proyek/$project->id/warna", ['color' => 9])->assertSessionHasErrors('color');
        $this->patch("/pengaturan/proyek/$project->id/warna", ['color' => 3])->assertSessionHasNoErrors();
        $this->assertSame(3, $project->fresh()->colour());
        $this->get('/pengaturan')->assertInertia(fn (Page $p) => $p->where('workspace', 'ICT Kalla')->where('weekStart', 0)->where('canAdmin', true));
    }
}
