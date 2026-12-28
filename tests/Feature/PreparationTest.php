<?php

namespace Tests\Feature;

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

/** Masa persiapan sebelum proyek berjalan, dan melanjutkan proyek yang ditunda. */
class PreparationTest extends TestCase
{
    private Project $project;

    private User $manager;

    private User $head;

    private string $url;

    protected function setUp(): void
    {
        parent::setUp();
        $this->project = $this->project(['status' => ProjectStatus::Persiapan]);
        $this->manager = $this->project->manager;
        $this->head = $this->user(Role::KepalaIct, $this->project->unit);
        $this->url = "/proyek/{$this->project->id}";
    }

    private function titles(User $user): array
    {
        return Notice::where('user_id', $user->id)->orderBy('id')->pluck('title')->all();
    }

    private function approve(User $by, Approval $approval)
    {
        return $this->actingAs($by)->post("/persetujuan/$approval->id", ['approve' => true]);
    }

    public function test_an_approved_proposal_starts_with_preparation(): void
    {
        $project = $this->project(['status' => ProjectStatus::Diajukan]);
        $this->approve($this->head, $this->approval($project, ApprovalType::ProyekBaru))->assertSessionHasNoErrors();
        $this->assertSame(ProjectStatus::Persiapan, $project->fresh()->status);
        $this->assertNull($this->fresh($project)->condition());
    }

    public function test_a_proposal_that_waited_past_its_deadline_is_not_approved(): void
    {
        $project = $this->project(['status' => ProjectStatus::Diajukan, 'end_date' => '2026-12-22']);
        $this->approve($this->head, $this->approval($project, ApprovalType::ProyekBaru))->assertSessionHasErrors('approval');
        $this->assertSame(ProjectStatus::Diajukan, $project->fresh()->status);
    }

    public function test_the_plan_can_be_arranged_but_not_worked_on(): void
    {
        $member = $this->user(Role::Anggota, $this->project->unit);
        $form = ['phase' => 'Awal', 'title' => 'Ukur', 'assignee_id' => $member->id, 'start_date' => '2026-12-24', 'due_date' => '2026-12-30'];
        $this->actingAs($this->manager)->post("$this->url/tim", ['user_id' => $member->id])->assertSessionHasNoErrors();
        $before = count($this->titles($member));
        $this->post($this->project->tasksUrl(), $form)->assertSessionHasNoErrors();
        $task = $this->project->tasks()->sole();
        $this->put($task->url(), ['due_date' => '2027-01-08'] + $form)->assertSessionHasNoErrors();
        $this->assertSame('2027-01-08', $task->fresh()->planned_due_date->toDateString(), 'rencana belum dikunci');
        $this->assertCount($before, $this->titles($member), 'penanggung jawab dikabari saat proyek mulai');

        $this->patch($task->url().'/status', ['status' => 'berjalan'])->assertForbidden();
        $this->post("$this->url/pengeluaran", ['category' => 'Material', 'amount' => 1, 'spent_on' => '2026-12-20', 'note' => 'x'])->assertForbidden();
        $this->post("$this->url/selesai", ['reason' => 'x'])->assertForbidden();
        $this->put("$this->url/anggaran", ['amounts' => ['Material' => 500_000]])->assertSessionHasNoErrors();
        $this->actingAs($member)->get('/tugas')->assertInertia(fn (Page $page) => $page->has('people', 0));
    }

    public function test_the_head_starts_the_project(): void
    {
        $this->actingAs($this->manager)->post("$this->url/mulai", ['reason' => 'Siap'])->assertSessionHasErrors('project');
        $member = $this->task($this->project, ['status' => TaskStatus::Belum, 'title' => 'Ukur'])->assignee;
        $late = $this->task($this->project, ['status' => TaskStatus::Belum, 'assignee_id' => $member->id, 'due_date' => '2026-12-22']);
        $this->post("$this->url/mulai", ['reason' => 'Siap'])->assertSessionHasErrors('project');
        $late->update(['due_date' => '2027-01-05', 'planned_due_date' => '2027-01-05']);
        $this->post("$this->url/mulai", ['reason' => 'Siap'])->assertSessionHasErrors(['project' => 'Tambahkan dokumen SRS dan Arsitektur sebelum memulai proyek.']);
        foreach (['SRS', 'Arsitektur'] as $kind) {
            $this->post("$this->url/dokumen", ['name' => $kind, 'kind' => $kind, 'url' => 'https://example.com/a'])->assertSessionHasNoErrors();
        }

        $this->post("$this->url/mulai", ['reason' => 'Siap'])->assertSessionHasNoErrors();
        $this->assertSame(['Rencana proyek menunggu keputusan Anda'], $this->titles($this->head));
        $this->approve($this->head, Approval::sole())->assertSessionHasNoErrors();
        $this->assertSame(ProjectStatus::Berjalan, $this->project->fresh()->status);
        $this->assertSame(["Proyek dimulai: {$this->project->name}"], $this->titles($member));
        $this->assertStringContainsString('2 tugas', Notice::where('user_id', $member->id)->sole()->body);
        $this->assertSame(['Rencana proyek disetujui'], $this->titles($this->manager));
    }

    public function test_schedule_changes_are_possible_while_preparing(): void
    {
        $this->actingAs($this->manager)->post("$this->url/pengajuan", ['type' => 'jadwal', 'new_value' => '2027-02-03', 'reason' => 'Izin'])->assertSessionHasNoErrors();
        $this->approve($this->head, Approval::sole())->assertSessionHasNoErrors();
        $this->assertSame('2027-02-03', $this->project->fresh()->end_date->toDateString());
    }

    public function test_an_old_schedule_request_never_shortens_the_project(): void
    {
        $approval = $this->approval($this->project, ApprovalType::Jadwal, '2027-02-10');
        $this->project->update(['end_date' => '2027-04-30']);
        $this->approve($this->head, $approval)->assertSessionHasErrors('approval');
        $this->assertSame('2027-04-30', $this->project->fresh()->end_date->toDateString());
    }

    public function test_a_second_proposal_never_resets_a_running_project(): void
    {
        $this->project->update(['status' => ProjectStatus::Berjalan]);
        $approval = $this->approval($this->project, ApprovalType::ProyekBaru);
        $this->approve($this->head, $approval)->assertSessionHasErrors('approval');
        $this->post("/persetujuan/$approval->id", ['approve' => false, 'note' => 'Ganda'])->assertSessionHasNoErrors();
        $this->assertSame(ProjectStatus::Berjalan, $this->project->fresh()->status);
    }

    public function test_finished_or_late_tasks_stay_once_the_project_runs(): void
    {
        $this->project->update(['status' => ProjectStatus::Berjalan]);
        $done = $this->task($this->project, ['status' => TaskStatus::Selesai]);
        $late = $this->task($this->project, ['planned_due_date' => '2026-12-22']);
        $open = $this->task($this->project);
        $this->actingAs($this->manager);
        $this->delete($done->url())->assertSessionHasErrors('task');
        $this->delete($late->url())->assertSessionHasErrors('task');
        $this->delete($open->url())->assertSessionHasNoErrors();
        $this->assertSame(2, $this->project->tasks()->count());
    }

    public function test_a_paused_project_resumes_with_a_new_deadline(): void
    {
        $this->project->update(['status' => ProjectStatus::Ditunda]);
        $task = $this->task($this->project, ['due_date' => '2026-12-20']);
        $resume = ['type' => 'status', 'new_value' => 'berjalan', 'reason' => 'Lahan kosong lagi'];
        $this->actingAs($this->manager)->post("$this->url/pengajuan", $resume + ['new_end_date' => '2027-01-31'])->assertSessionHasErrors('new_end_date');
        $this->post("$this->url/pengajuan", $resume + ['new_end_date' => '2027-02-10'])->assertSessionHasNoErrors();
        $this->assertStringContainsString('tenggat baru 10 Feb 2027', Approval::sole()->change());

        $this->approve($this->head, Approval::sole())->assertSessionHasNoErrors();
        $project = $this->fresh($this->project);
        $this->assertSame(['2027-02-10', 'sesuai'], [$project->end_date->toDateString(), $project->condition()]);
        $this->assertSame('2026-12-30', $task->fresh()->due_date->toDateString());
    }

    public function test_a_running_project_without_tasks_is_at_risk(): void
    {
        $this->project->update(['status' => ProjectStatus::Berjalan]);
        $this->assertSame('berisiko', $this->fresh($this->project)->condition());
        $this->task($this->project);
        $this->assertSame('sesuai', $this->fresh($this->project)->condition());
    }
}
