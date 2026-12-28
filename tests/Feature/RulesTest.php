<?php

namespace Tests\Feature;

use App\Enums\ApprovalStatus;
use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Approval;
use App\Models\Task;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class RulesTest extends TestCase
{
    public function test_progress_is_finished_tasks_over_all_tasks(): void
    {
        $project = $this->project();
        $this->assertSame(0, $this->fresh($project)->progress());

        $this->task($project, ['status' => TaskStatus::Selesai]);
        $this->task($project);
        $this->task($project);
        $this->assertSame(33, $this->fresh($project)->progress());
    }

    public function test_project_is_late_by_its_own_deadline(): void
    {
        $project = $this->fresh($this->project(['end_date' => '2026-12-20']));
        $this->assertSame(3, $project->daysLate());
        $this->assertSame('terlambat', $project->condition());
    }

    public function test_project_is_late_by_its_oldest_unfinished_task(): void
    {
        $project = $this->project();
        $this->task($project, ['due_date' => '2026-12-11']);
        $this->task($project, ['due_date' => '2026-12-21']);
        $this->task($project, ['due_date' => '2026-12-02', 'status' => TaskStatus::Selesai]);
        $this->assertSame(12, $this->fresh($project)->daysLate());
    }

    public function test_deadline_today_is_not_late(): void
    {
        $project = $this->project(['end_date' => '2026-12-23']);
        $this->task($project, ['due_date' => '2026-12-23']);
        $this->assertSame('sesuai', $this->fresh($project)->condition());
    }

    public function test_blocked_task_makes_project_at_risk_unless_late(): void
    {
        $project = $this->project();
        $this->task($project, ['status' => TaskStatus::Terhambat]);
        $this->assertSame('berisiko', $this->fresh($project)->condition());

        $this->task($project, ['due_date' => '2026-12-22']);
        $this->assertSame('terlambat', $this->fresh($project)->condition());
    }

    public function test_condition_only_applies_to_running_projects(): void
    {
        foreach (array_filter(ProjectStatus::cases(), fn ($s) => $s !== ProjectStatus::Berjalan) as $status) {
            $project = $this->project(['status' => $status, 'end_date' => '2026-12-01']);
            $this->assertNull($this->fresh($project)->condition());
        }
    }

    public function test_over_budget_needs_more_than_the_budget(): void
    {
        $this->assertFalse($this->project(['spent' => 1_000_000])->overBudget());
        $this->assertTrue($this->project(['spent' => 1_000_001])->overBudget());
    }

    public function test_approved_schedule_moves_unfinished_tasks(): void
    {
        $project = $this->project();
        $waiting = $this->task($project, ['status' => TaskStatus::Belum]);
        $blocked = $this->task($project, ['status' => TaskStatus::Terhambat]);
        $done = $this->task($project, ['status' => TaskStatus::Selesai]);

        $this->approval($project, ApprovalType::Jadwal, '2027-02-05')->decide($this->user(Role::KepalaUnit, $project->unit), true, null);

        $dates = fn (Task $t) => [$t->fresh()->start_date->toDateString(), $t->fresh()->due_date->toDateString()];
        $this->assertSame('2027-02-05', $project->fresh()->end_date->toDateString());
        $this->assertSame(['2026-12-15', '2027-01-15'], $dates($waiting));
        $this->assertSame(['2026-12-10', '2027-01-15'], $dates($blocked));
        $this->assertSame(['2026-12-10', '2027-01-10'], $dates($done));
    }

    public function test_approved_budget_replaces_the_old_one(): void
    {
        $project = $this->project();
        $before = $project->budget;
        $approval = $this->approval($project, ApprovalType::Anggaran, '1500000');
        $stale = Approval::find($approval->id); // layar Kepala Unit kedua yang belum dimuat ulang

        $approval->decide($this->user(Role::KepalaUnit, $project->unit), true, null);
        $this->assertSame(ApprovalStatus::Menunggu, $approval->fresh()->status);
        $this->assertSame($before, $project->fresh()->budget);

        try {
            $stale->decide($this->user(Role::KepalaUnit, $project->unit), true, null);
            $this->fail('Kepala Unit kedua tidak boleh melewati Direksi.');
        } catch (ValidationException) {
        }
        $this->assertSame($before, $project->fresh()->budget);

        $approval->fresh()->decide($this->user(Role::Direksi), true, null);
        $this->assertSame(ApprovalStatus::Disetujui, $approval->fresh()->status);
        $this->assertSame(1_500_000, $project->fresh()->budget);
    }

    public function test_either_side_can_reject_a_budget(): void
    {
        foreach ([false, true] as $endorsed) {
            $project = $this->project();
            $approval = $this->approval($project, ApprovalType::Anggaran, '1500000');
            if ($endorsed) {
                $approval->decide($this->user(Role::KepalaUnit, $project->unit), true, null);
            }
            $approval->decide($this->user($endorsed ? Role::Direksi : Role::KepalaUnit, $project->unit), false, 'Terlalu mahal');
            $this->assertSame(ApprovalStatus::Ditolak, $approval->fresh()->status);
            $this->assertSame(1_000_000, $project->fresh()->budget);
        }
    }

    public function test_rejection_changes_nothing_on_the_project(): void
    {
        $project = $this->project();
        $task = $this->task($project);
        $this->approval($project, ApprovalType::Jadwal, '2027-02-05')->decide($this->user(Role::KepalaUnit, $project->unit), false, 'Belum perlu');

        $this->assertSame('2027-01-31', $project->fresh()->end_date->toDateString());
        $this->assertSame('2027-01-10', $task->fresh()->due_date->toDateString());
    }

    public function test_new_project_starts_or_is_rejected(): void
    {
        foreach ([[true, ProjectStatus::Persiapan], [false, ProjectStatus::Ditolak]] as [$approve, $expected]) {
            $project = $this->project(['status' => ProjectStatus::Diajukan]);
            $approval = $this->approval($project, ApprovalType::ProyekBaru);
            $approval->decide($this->user(Role::KepalaUnit, $project->unit), true, null);
            $this->assertSame(ProjectStatus::Diajukan, $project->fresh()->status);
            $approval->decide($this->user(Role::Direksi), $approve, 'Catatan');
            $this->assertSame($expected, $project->fresh()->status);
        }
    }

    public function test_a_request_is_decided_only_once(): void
    {
        $project = $this->project();
        $approval = $this->approval($project, ApprovalType::Jadwal, '2027-02-05');
        $stale = Approval::find($approval->id); // salinan yang masih "menunggu", seperti di layar orang kedua
        $approval->decide($this->user(Role::KepalaUnit, $project->unit), true, null);

        try {
            $stale->decide($this->user(Role::KepalaUnit, $project->unit), false, 'Tidak');
            $this->fail('Keputusan kedua seharusnya ditolak.');
        } catch (ValidationException) {
        }

        $this->assertSame(ApprovalStatus::Disetujui, $approval->fresh()->status);
        $this->assertSame('2027-02-05', $project->fresh()->end_date->toDateString());
    }

    public function test_active_this_week_counts_overdue_and_current_open_tasks(): void
    {
        $project = $this->project();
        $this->task($project, ['due_date' => '2026-12-11']);                                       // lewat tenggat
        $this->task($project, ['start_date' => '2026-12-27', 'due_date' => '2027-01-05']);        // mulai Minggu ini
        $this->task($project, ['start_date' => '2026-12-28', 'due_date' => '2027-01-05']);        // minggu depan
        $this->task($project, ['status' => TaskStatus::Selesai]);
        $this->task($this->project(['status' => ProjectStatus::Diajukan]));                        // proyek belum jalan
        $this->assertSame(2, Task::activeThisWeek()->count());
    }
}
