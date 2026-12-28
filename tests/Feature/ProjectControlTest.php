<?php

namespace Tests\Feature;

use App\Enums\ApprovalStatus;
use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Approval;
use App\Models\Notice;
use App\Models\Project;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** Rencana awal, batas mundur jadwal, pemeriksaan hasil, dan serah terima. */
class ProjectControlTest extends TestCase
{
    private Project $project;

    private User $manager;

    private User $head;

    private User $direksi;

    protected function setUp(): void
    {
        parent::setUp();
        $this->project = $this->project(); // 1 Des 2026 sampai 31 Jan 2027, 61 hari
        $this->manager = $this->project->manager;
        $this->head = $this->user(Role::KepalaUnit, $this->project->unit);
        $this->direksi = $this->user(Role::Direksi);
    }

    private function titles(User $user): array
    {
        return Notice::where('user_id', $user->id)->orderBy('id')->pluck('title')->all();
    }

    private function reschedule(string $end): Approval
    {
        $this->actingAs($this->manager)->post("/proyek/{$this->project->id}/pengajuan", ['type' => 'jadwal', 'new_value' => $end, 'reason' => 'Hujan'])->assertSessionHasNoErrors();

        return Approval::latest('id')->first();
    }

    private function decide(User $by, Approval $approval, bool $approve = true)
    {
        return $this->actingAs($by)->post("/persetujuan/$approval->id", ['approve' => $approve, 'note' => 'Lengkapi dulu']);
    }

    public function test_moving_an_overdue_deadline_does_not_hide_the_delay(): void
    {
        $task = $this->task($this->project, ['due_date' => '2026-12-15']);
        $this->actingAs($this->manager)->put($task->url(), [
            'phase' => $task->phase, 'title' => $task->title, 'assignee_id' => $task->assignee_id, 'start_date' => '2026-12-10', 'due_date' => '2027-01-20',
        ])->assertSessionHasNoErrors();

        $this->assertSame('2027-01-20', $task->fresh()->due_date->toDateString());
        $fresh = $this->fresh($this->project);
        $this->assertSame(['terlambat', 8, 1], [$fresh->condition(), $fresh->daysLate(), $fresh->planned_count]);
        // Penanggung jawabnya bekerja dari tenggat baru, dan rencananya tetap terlihat.
        $this->actingAs($task->assignee)->get('/tugas')->assertInertia(fn (Page $page) => $page
            ->where('people.0.tasks.0.due', '2027-01-20')->where('people.0.tasks.0.plannedDue', '2026-12-15')->where('people.0.tasks.0.state', 'berjalan'));

        $this->patch($task->url().'/status', ['status' => 'selesai']);
        $this->actingAs($this->direksi)->get('/kinerja')->assertInertia(fn (Page $page) => $page->where('projects.0.due.5', 1)->where('projects.0.onTime.5', 0));
    }

    public function test_an_approved_schedule_moves_the_plan(): void
    {
        $task = $this->task($this->project, ['due_date' => '2026-12-20']);
        $this->decide($this->head, $this->reschedule('2027-02-05'))->assertSessionHasNoErrors();

        $this->assertSame('2026-12-25', $task->fresh()->planned_due_date->toDateString());
        $this->assertSame('sesuai', $this->fresh($this->project)->condition());
        $this->assertSame('2027-01-31', $this->project->fresh()->initial_end_date->toDateString());
    }

    public function test_a_long_delay_needs_direksi_even_when_split(): void
    {
        // 10% dari 61 hari: 6 hari, jadi sampai 6 Februari cukup Kepala Unit.
        $short = $this->reschedule('2027-02-06');
        $this->decide($this->head, $short)->assertSessionHasNoErrors();
        $this->assertSame(ApprovalStatus::Disetujui, $short->fresh()->status);

        $again = $this->reschedule('2027-02-07');
        $this->decide($this->head, $again)->assertSessionHasNoErrors();
        $this->assertSame(ApprovalStatus::Menunggu, $again->fresh()->status);
        $this->assertSame('2027-02-06', $this->project->fresh()->end_date->toDateString());
        $this->assertContains('Perubahan jadwal menunggu keputusan Anda', $this->titles($this->direksi));

        $this->decide($this->direksi, $again->fresh())->assertSessionHasNoErrors();
        $this->assertSame('2027-02-07', $this->project->fresh()->end_date->toDateString());
    }

    public function test_the_manager_checks_finished_work(): void
    {
        $task = $this->task($this->project);
        $this->actingAs($task->assignee)->patch($task->url().'/status', ['status' => 'selesai']);
        $this->assertSame(100, $this->fresh($this->project)->progress(), 'langsung dihitung');
        $this->post($task->url().'/terima')->assertForbidden();

        $this->actingAs($this->manager)->get('/tugas')->assertInertia(fn (Page $page) => $page->has('unchecked', 1)->where('unchecked.0.canCheck', true));
        $this->post($task->url().'/terima')->assertSessionHasNoErrors();
        $this->assertNotNull($task->fresh()->checked_at);
        $this->assertSame('terima', $task->logs()->latest('id')->first()->type);
        $this->assertSame(0, Notice::where('user_id', $this->manager->id)->whereNull('read_at')->count());
        $this->get('/tugas')->assertInertia(fn (Page $page) => $page->has('unchecked', 0));
        $this->post($task->url().'/terima')->assertForbidden();

        // Dibuka lagi berarti hasilnya perlu diperiksa lagi.
        $this->post($task->url().'/kembalikan', ['reason' => 'Foto kurang']);
        $this->assertNull($task->fresh()->checked_at);
        // Yang diselesaikan manajer sendiri tidak perlu diperiksa lagi olehnya.
        $this->patch($task->url().'/status', ['status' => 'selesai']);
        $this->assertNotNull($task->fresh()->checked_at);
    }

    public function test_a_project_is_closed_by_its_unit_head(): void
    {
        $base = "/proyek/{$this->project->id}";
        $task = $this->task($this->project, ['status' => TaskStatus::Selesai]);
        $risk = $this->project->risks()->create(['title' => 'Banjir', 'likelihood' => 3, 'impact' => 3, 'mitigation' => 'Pompa', 'owner_id' => $task->assignee_id, 'status' => 'terbuka']);
        $note = $this->project->feedback()->create(['author_id' => $this->direksi->id, 'body' => 'Bagaimana hasilnya?']);

        $this->actingAs($this->manager)->get($base)->assertInertia(fn (Page $page) => $page
            ->where('closing', ['tasks' => 0, 'unchecked' => 1, 'risks' => 1, 'feedback' => 1, 'pending' => 0, 'unproven' => 1]));
        $this->post("$base/selesai", ['reason' => 'Gudang siap dipakai'])->assertSessionHasErrors('project');

        $task->update(['checked_at' => now()]);
        $risk->update(['status' => 'ditutup']);
        $note->update(['handled_at' => now(), 'handled_by' => $this->manager->id, 'reply' => 'Baik']);
        $this->post("$base/selesai")->assertSessionHasErrors('reason');
        $this->post("$base/selesai", ['reason' => 'Gudang siap dipakai'])->assertSessionHasNoErrors();
        $this->assertSame(ProjectStatus::Berjalan, $this->project->fresh()->status);
        $this->assertSame(['Serah terima proyek menunggu keputusan Anda'], $this->titles($this->head));

        $approval = Approval::sole();
        $this->assertSame([ApprovalType::Status, 'berjalan', 'selesai'], [$approval->type, $approval->old_value, $approval->new_value]);
        $this->decide($this->direksi, $approval)->assertForbidden();

        // Keadaannya berubah selama menunggu, jadi belum bisa diterima.
        $task->update(['status' => TaskStatus::Berjalan]);
        $this->decide($this->head, $approval)->assertSessionHasErrors('approval');
        $task->update(['status' => TaskStatus::Selesai, 'checked_at' => now()]);

        $this->decide($this->head, $approval)->assertSessionHasNoErrors();
        $this->assertSame(ProjectStatus::Selesai, $this->project->fresh()->status);
        $this->assertContains("Proyek selesai: {$this->project->name}", $this->titles($this->direksi));
        $this->assertContains('Serah terima proyek disetujui', $this->titles($task->assignee));
    }

    public function test_a_rejected_handover_keeps_the_project_running(): void
    {
        $this->task($this->project, ['status' => TaskStatus::Selesai, 'checked_at' => now()]);
        $this->actingAs($this->manager)->post("/proyek/{$this->project->id}/selesai", ['reason' => 'Siap'])->assertSessionHasNoErrors();
        $this->decide($this->head, Approval::sole(), false)->assertSessionHasNoErrors();
        $this->assertSame(ProjectStatus::Berjalan, $this->project->fresh()->status);
        $this->assertContains('Serah terima proyek ditolak', $this->titles($this->manager));
    }
}
