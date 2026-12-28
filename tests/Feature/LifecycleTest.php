<?php

namespace Tests\Feature;

use App\Enums\ApprovalStatus;
use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Models\Approval;
use App\Models\Notice;
use App\Models\Project;
use Illuminate\Validation\ValidationException;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

class LifecycleTest extends TestCase
{
    public function test_small_budget_changes_stop_at_the_unit_head(): void
    {
        $head = $this->user(Role::KepalaUnit, $this->unit());
        $decide = function (Project $project, int $new) use ($head) {
            $approval = $this->approval($project, ApprovalType::Anggaran, (string) $new);
            $approval->decide($head, true, null);

            return $approval->fresh()->status;
        };

        $project = $this->project(); // anggaran awal 1.000.000, batasnya 1.100.000
        $this->assertSame(ApprovalStatus::Disetujui, $decide($project, 1_100_000));
        $this->assertSame(1_100_000, $project->fresh()->budget);
        // Dihitung dari anggaran awal, jadi kenaikan kecil berikutnya tetap naik ke Direksi.
        $this->assertSame(ApprovalStatus::Menunggu, $decide($project, 1_100_001));
        $this->assertSame(1_100_000, $project->fresh()->budget);

        // Sudah di atas batas karena Direksi pernah setuju: penurunan cukup Kepala Unit, kenaikan tidak.
        $raised = $this->project();
        $raised->update(['budget' => 2_000_000]);
        $this->assertSame(ApprovalStatus::Menunggu, $decide($raised, 2_000_001));
        $this->assertSame(ApprovalStatus::Disetujui, $decide($raised, 1_500_000));
    }

    public function test_a_budget_cannot_go_below_what_is_spent(): void
    {
        $project = $this->project(['spent' => 800_000]);
        $url = "/proyek/{$project->id}/pengajuan";
        $this->actingAs($project->manager);
        $this->post($url, ['type' => 'anggaran', 'new_value' => '799999', 'reason' => 'x'])->assertSessionHasErrors('new_value');
        $this->post($url, ['type' => 'anggaran', 'new_value' => '800000', 'reason' => 'x'])->assertSessionHasNoErrors();

        // Realisasi naik selama pengajuan menunggu.
        $project->update(['spent' => 900_000]);
        $approval = Approval::sole();
        $this->actingAs($this->user(Role::KepalaUnit, $project->unit));
        $this->post("/persetujuan/{$approval->id}", ['approve' => true])->assertSessionHasErrors('approval');
        $this->assertSame([ApprovalStatus::Menunggu, 1_000_000], [$approval->fresh()->status, $project->fresh()->budget]);
        $this->post("/persetujuan/{$approval->id}", ['approve' => false, 'note' => 'Ajukan lagi'])->assertSessionHasNoErrors();
    }

    public function test_a_withdrawn_request_frees_the_project(): void
    {
        $project = $this->project();
        $approval = $this->approval($project, ApprovalType::Jadwal, '2027-02-10');
        $stale = Approval::find($approval->id);
        $this->actingAs($project->manager)->delete("/persetujuan/{$approval->id}")->assertSessionHasNoErrors();
        $this->assertSame(ApprovalStatus::Ditarik, $approval->fresh()->status);

        // Kepala Unit yang halamannya belum dimuat ulang tidak bisa lagi memutuskan.
        try {
            $stale->decide($this->user(Role::KepalaUnit), true, null);
            $this->fail('Pengajuan yang ditarik tidak boleh diputuskan.');
        } catch (ValidationException) {
        }
        $this->assertSame('2027-01-31', $project->fresh()->end_date->toDateString());
        $this->delete("/persetujuan/{$approval->id}")->assertSessionHasErrors('approval');
        $this->post("/proyek/{$project->id}/pengajuan", ['type' => 'jadwal', 'new_value' => '2027-02-20', 'reason' => 'Baru'])->assertSessionHasNoErrors();
    }

    public function test_a_rejected_project_is_fixed_and_sent_again(): void
    {
        $project = $this->project(['status' => ProjectStatus::Diajukan]);
        $first = $this->approval($project, ApprovalType::ProyekBaru);
        $first->decide($this->user(Role::KepalaUnit), false, 'Terlalu mahal');
        $this->actingAs($project->manager)->get("/proyek/{$project->id}")
            ->assertInertia(fn (Page $page) => $page->where('canResubmit', true)->where('proposal.note', 'Terlalu mahal'));

        $form = ['name' => 'Gudang Kecil', 'start_date' => '2027-01-01', 'end_date' => '2027-06-01', 'budget' => 500_000, 'reason' => 'Lebih hemat'];
        $url = "/proyek/{$project->id}/ajukan-ulang";
        $this->post($url, ['budget' => 0] + $form)->assertSessionHasErrors('budget');
        $this->post($url, $form + ['manager_id' => $this->user(Role::Manajer)->id])->assertSessionHasNoErrors();

        $again = $project->fresh();
        $this->assertSame(['Gudang Kecil', 500_000, 500_000, ProjectStatus::Diajukan, $project->manager_id],
            [$again->name, $again->budget, $again->initial_budget, $again->status, $again->manager_id]);
        $this->assertSame([ApprovalStatus::Ditolak, ApprovalStatus::Menunggu], $again->approvals()->orderBy('id')->get()->map->status->all());
        $this->assertSame('500000', $again->approvals()->latest('id')->first()->new_value);
        $this->post($url, $form)->assertForbidden();
    }

    public function test_a_withdrawn_proposal_can_be_sent_again(): void
    {
        $project = $this->project(['status' => ProjectStatus::Diajukan]);
        $approval = $this->approval($project, ApprovalType::ProyekBaru);
        $this->actingAs($project->manager)->delete("/persetujuan/{$approval->id}")->assertSessionHasNoErrors();
        $this->assertSame(ProjectStatus::Ditarik, $project->fresh()->status);
        $this->assertTrue($project->manager->can('resubmit', $project->fresh()));
    }

    public function test_the_unit_head_replaces_the_manager(): void
    {
        $project = $this->project();
        $old = $project->manager;
        $task = $this->task($project, ['assignee_id' => $old->id]);
        $new = $this->user(Role::Manajer, $project->unit);
        $url = "/proyek/{$project->id}/manajer";
        $this->actingAs($this->user(Role::KepalaUnit, $project->unit));

        $this->patch($url, ['manager_id' => $this->user(Role::Manajer, $this->unit('Kalla Aspal'))->id])->assertSessionHasErrors('manager_id');
        $this->patch($url, ['manager_id' => $this->user(Role::Anggota, $project->unit)->id])->assertSessionHasErrors('manager_id');
        $this->patch($url, ['manager_id' => $new->id])->assertSessionHasNoErrors();

        $project = $project->fresh();
        $this->assertTrue($new->can('manage', $project));
        $this->assertFalse($old->can('manage', $project));
        // Tugas manajer lama tetap punya penanggung jawab yang bisa memperbaruinya.
        $this->assertTrue($project->members->contains($old) && $old->can('updateStatus', $task->fresh()));
    }

    public function test_a_project_is_paused_resumed_and_cancelled(): void
    {
        $project = $this->project();
        $task = $this->task($project);
        $manager = $project->manager;
        $direksi = $this->user(Role::Direksi);
        $url = "/proyek/{$project->id}/pengajuan";
        $move = function (string $status) use ($project, $manager, $direksi, $url) {
            $this->actingAs($manager)->post($url, ['type' => 'status', 'new_value' => $status, 'reason' => 'x'])->assertSessionHasNoErrors();
            $approval = $project->approvals()->where('type', 'status')->latest('id')->first();
            $this->actingAs($direksi)->post("/persetujuan/{$approval->id}", ['approve' => true])->assertSessionHas('message', 'Pengajuan disetujui.');

            return $project->fresh()->status;
        };

        $this->actingAs($manager)->post($url, ['type' => 'status', 'new_value' => 'selesai', 'reason' => 'x'])->assertSessionHasErrors('new_value');
        $this->assertSame(ProjectStatus::Ditunda, $move('ditunda'));
        $this->assertFalse($manager->can('updateStatus', $task->fresh()));
        $this->actingAs($manager)->post($url, ['type' => 'jadwal', 'new_value' => '2027-03-01', 'reason' => 'x'])->assertForbidden();
        $this->assertSame(ProjectStatus::Berjalan, $move('berjalan'));

        // Pembatalan menutup pengajuan lain yang masih menunggu.
        $budget = $this->approval($project, ApprovalType::Anggaran, '1500000');
        $this->assertSame(ProjectStatus::Dibatalkan, $move('dibatalkan'));
        $this->assertSame([ApprovalStatus::Ditarik, 'Proyek dibatalkan.'], [$budget->fresh()->status, $budget->fresh()->note]);
        $this->assertSame(ProjectStatus::Berjalan, $move('berjalan'));
    }

    public function test_feedback_is_answered_once(): void
    {
        $project = $this->project();
        $direksi = $this->user(Role::Direksi);
        $question = $project->feedback()->create(['author_id' => $direksi->id, 'body' => 'Kapan?']);
        $own = $project->feedback()->create(['author_id' => $project->manager_id, 'body' => 'Catatan']);
        $url = "/proyek/{$project->id}/feedback";
        $this->actingAs($project->manager);

        $this->get('/proyek')->assertInertia(fn (Page $page) => $page->where('projects.0.openFeedback', 1));
        $this->patch("$url/{$own->id}", ['reply' => 'x'])->assertForbidden();
        $this->patch("$url/{$question->id}")->assertSessionHasErrors('reply');
        $this->patch("$url/{$question->id}", ['reply' => 'Senin'])->assertSessionHasNoErrors();
        $this->patch("$url/{$question->id}", ['reply' => 'Selasa'])->assertSessionHasErrors('reply');
        $this->patch("/proyek/{$this->project(['manager_id' => $project->manager_id])->id}/feedback/{$question->id}", ['reply' => 'x'])->assertNotFound();

        $this->actingAs($direksi)->get("/proyek/{$project->id}")->assertInertia(fn (Page $page) => $page
            ->where('feedback.1.reply', 'Senin')->where('feedback.1.handler', $project->manager->name)->where('feedback.1.open', false)
            ->where('feedback.0.open', false)->where('canAnswer', false));
    }

    public function test_the_decision_card_has_what_the_decider_needs(): void
    {
        $project = $this->project(['spent' => 400_000]);
        $this->task($project);
        $this->approval($project, ApprovalType::Anggaran, '1500000');
        $this->actingAs($this->user(Role::KepalaUnit, $project->unit))->get('/persetujuan')->assertInertia(fn (Page $page) => $page
            ->where('approvals.0.spent', 400_000)->where('approvals.0.tasks', 1)->where('approvals.0.progress', 0)
            ->where('approvals.0.forwards', true)->where('approvals.0.canDecide', true)->where('approvals.0.canWithdraw', false));
    }

    public function test_schedule_and_budget_changes_wait_while_the_project_is_paused(): void
    {
        $project = $this->project();
        $task = $this->task($project);
        $schedule = $this->approval($project, ApprovalType::Jadwal, '2027-02-06');
        $budget = $this->approval($project, ApprovalType::Anggaran, '1050000');
        $project->update(['status' => ProjectStatus::Ditunda]);

        $this->actingAs($this->user(Role::KepalaUnit, $project->unit));
        foreach ([$schedule, $budget] as $approval) {
            $this->post("/persetujuan/{$approval->id}", ['approve' => true])->assertSessionHasErrors('approval');
            $this->assertSame(ApprovalStatus::Menunggu, $approval->fresh()->status);
        }
        $this->assertSame('2027-01-31', $project->fresh()->end_date->toDateString());
        $this->assertSame('2027-01-10', $task->fresh()->due_date->toDateString());
        // Menolak tidak mengubah proyek, jadi tetap boleh.
        $this->post("/persetujuan/{$budget->id}", ['approve' => false, 'note' => 'Nanti saja'])->assertSessionHasNoErrors();

        $project->update(['status' => ProjectStatus::Berjalan]);
        $this->post("/persetujuan/{$schedule->id}", ['approve' => true])->assertSessionHasNoErrors();
        $this->assertSame('2027-02-06', $project->fresh()->end_date->toDateString());
    }

    public function test_a_unit_without_a_head_goes_straight_to_direksi(): void
    {
        $manager = $this->user(Role::Manajer, $this->unit());
        $this->user(Role::KepalaUnit, $this->unit('Unit lain'));
        $direksi = $this->user(Role::Direksi);
        $this->actingAs($manager)->post('/proyek', ['name' => 'Gudang', 'start_date' => '2026-12-24', 'end_date' => '2027-02-01', 'budget' => 1000, 'reason' => 'Perlu'])
            ->assertSessionHasNoErrors()->assertSessionHas('message', 'Proyek diajukan ke Direksi.');
        $this->assertSame(['Proyek baru menunggu keputusan Anda'], Notice::where('user_id', $direksi->id)->pluck('title')->all());

        $this->actingAs($direksi)->get('/persetujuan')->assertInertia(fn (Page $page) => $page
            ->where('approvals.0.canDecide', true)->where('approvals.0.waitingFor', 'Direksi')->where('user.toDecide', 1));
        $this->post('/persetujuan/'.Approval::sole()->id, ['approve' => true])->assertSessionHasNoErrors();
        $this->assertSame(ProjectStatus::Persiapan, Project::sole()->status);
    }
}
