<?php

namespace Tests\Feature;

use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Approval;
use App\Models\Project;
use App\Models\TaskLog;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** Hari ini Rabu, 23 Desember 2026. */
class KpiTest extends TestCase
{
    private function open(User $user, callable $check): void
    {
        $this->actingAs($user)->get('/kinerja')->assertOk()->assertInertia(fn (Page $page) => $check($page->component('kpi')));
    }

    /** @param list<string> $finished tanggal tugas ditandai selesai, bisa lebih dari sekali */
    private function due(Project $project, string $due, array $finished = [], TaskStatus $status = TaskStatus::Selesai): void
    {
        $task = $this->task($project, ['start_date' => '2026-06-01', 'due_date' => $due, 'status' => $status]);
        foreach ($finished as $at) {
            TaskLog::forceCreate(['task_id' => $task->id, 'user_id' => $task->assignee_id, 'type' => 'status', 'status' => TaskStatus::Selesai, 'created_at' => "$at 16:00:00", 'updated_at' => now()]);
        }
    }

    private function decided(Project $project, string $status, string $from, ?string $to): void
    {
        Approval::whereKey($this->approval($project, ApprovalType::Jadwal, '2027-03-01')->id)->update(['status' => $status, 'created_at' => $from, 'decided_at' => $to, 'decided_by' => $to ? $this->user(Role::KepalaIct)->id : null]);
    }

    public function test_on_time_counts_tasks_by_the_month_they_were_due(): void
    {
        $project = $this->project(['start_date' => '2026-06-01']);
        $this->due($project, '2026-06-30', ['2026-06-30']); // di luar enam bulan
        $this->due($project, '2026-07-01', ['2026-07-01']); // selesai tepat di hari tenggat
        $this->due($project, '2026-07-31', ['2026-08-01']); // selesai sehari setelahnya
        $this->due($project, '2026-11-10', ['2026-11-09', '2026-11-12']); // dibuka lagi, lalu selesai terlambat
        $this->due($project, '2026-12-22', status: TaskStatus::Berjalan); // lewat tenggat dan belum selesai
        $this->due($project, '2026-12-23', status: TaskStatus::Berjalan); // masih punya waktu hari ini
        $this->due($project, '2026-12-23', ['2026-12-23']);
        $this->due($project, '2026-12-30', ['2026-12-20']); // belum jatuh tempo

        $this->open($this->user(Role::KepalaIct), fn (Page $page) => $page
            ->where('months', ['2026-07-01', '2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'])
            ->where('projects.0.due', [2, 0, 0, 0, 1, 2])
            ->where('projects.0.onTime', [1, 0, 0, 0, 0, 1]));
    }

    public function test_only_running_and_finished_projects_are_measured(): void
    {
        foreach (ProjectStatus::cases() as $status) {
            $this->project(['name' => $status->value, 'status' => $status]);
        }

        $this->open($this->user(Role::KepalaIct), fn (Page $page) => $page
            ->where('projects', fn ($projects) => $projects->pluck('name')->all() === ['berjalan', 'selesai']));
    }

    public function test_projects_carry_the_same_figures_as_the_dashboard(): void
    {
        $project = $this->project(['budget' => 100, 'spent' => 120]);
        $this->due($project, '2026-12-22', ['2026-12-20']);
        $this->due($project, '2026-12-22', status: TaskStatus::Berjalan);

        $this->open($this->user(Role::KepalaIct), fn (Page $page) => $page
            ->where('projects.0.done', 1)->where('projects.0.planned', 2)->where('projects.0.overBudget', true)
            ->where('projects.0.condition', 'terlambat')->where('projects.0.daysLate', 1));
    }

    public function test_approval_time_covers_decisions_of_the_last_six_months(): void
    {
        $project = $this->project();
        $this->decided($project, 'disetujui', '2026-12-01 09:00', '2026-12-03 21:00');
        $this->decided($project, 'ditolak', '2026-06-30 09:00', '2026-07-01 09:00');
        $this->decided($project, 'disetujui', '2026-06-01 09:00', '2026-06-30 09:00');
        $this->decided($project, 'ditarik', '2026-12-01 09:00', '2026-12-02 09:00');
        $this->decided($project, 'menunggu', '2026-12-19 09:00', null);

        $this->open($this->user(Role::KepalaIct), fn (Page $page) => $page
            ->where('decisions', fn ($list) => $list->pluck('days')->map(fn ($d) => (float) $d)->sort()->values()->all() === [1.0, 2.5])
            ->has('waiting', 1)->where('waiting.0.days', 4)->where('waiting.0.unit', 'Bumi Karsa'));
    }

    public function test_everyone_sees_only_their_own_projects(): void
    {
        $ours = $this->project();
        $hidden = $this->project(['unit_id' => $this->unit('Kalla Aspal')->id, 'name' => 'Rahasia']);
        foreach ([$ours, $hidden] as $project) {
            $this->decided($project, 'disetujui', '2026-12-01 09:00', '2026-12-02 09:00');
            $this->decided($project, 'menunggu', '2026-12-19 09:00', null);
        }

        foreach ([[Role::KepalaIct, 2], [Role::Pengguna, 1], [Role::Anggota, 0]] as [$role, $n]) {
            $this->open($this->user($role, $ours->unit), fn (Page $page) => $page->has('projects', $n)->has('decisions', $n)->has('waiting', $n));
        }
        $this->open($ours->manager, fn (Page $page) => $page->has('projects', 1)->where('projects.0.id', $ours->id)->has('decisions', 1));
    }

    public function test_targets_come_from_the_configuration(): void
    {
        config(['projectx.kpi.on_time' => 80]);
        $this->open($this->user(Role::KepalaIct), fn (Page $page) => $page->where('targets', ['on_time' => 80, 'plan' => 95, 'budget' => 95, 'approval_days' => 3]));
    }

    public function test_guests_are_sent_to_login(): void
    {
        $this->get('/kinerja')->assertRedirect('/masuk');
    }

    public function test_a_finished_task_keeps_the_deadline_it_was_measured_by(): void
    {
        $project = $this->project(['start_date' => '2026-10-01']);
        $task = $this->task($project, ['start_date' => '2026-11-01', 'due_date' => '2026-11-20', 'status' => TaskStatus::Selesai]);
        $form = ['phase' => 'Persiapan', 'title' => 'Judul baru', 'assignee_id' => $task->assignee_id, 'start_date' => '2026-11-01'];
        $url = "/proyek/$project->id/tugas/$task->id";

        $this->actingAs($project->manager)->put($url, $form + ['due_date' => '2027-01-20'])->assertSessionHasErrors('due_date');
        $this->assertSame('2026-11-20', $task->fresh()->due_date->toDateString());
        $this->put($url, $form + ['due_date' => '2026-11-20'])->assertSessionHasNoErrors();
        $this->assertSame('Judul baru', $task->fresh()->title);
    }
}
