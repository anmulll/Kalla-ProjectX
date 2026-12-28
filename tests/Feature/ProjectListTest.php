<?php

namespace Tests\Feature;

use App\Enums\ApprovalType;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\CalendarEvent;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** Hari ini Rabu, 23 Desember 2026. */
class ProjectListTest extends TestCase
{
    public function test_a_card_shows_every_step_and_the_three_nearest_tasks(): void
    {
        $project = $this->project();
        foreach ([
            ['Terakhir', '2026-12-20', '2027-01-20', TaskStatus::Belum],
            ['Selesai', '2026-12-01', '2026-12-05', TaskStatus::Selesai],
            ['Lewat', '2026-12-02', '2026-12-22', TaskStatus::Terhambat],
            ['Hari ini', '2026-12-03', '2026-12-23', TaskStatus::Berjalan],
            ['Terhambat', '2026-12-04', '2027-01-04', TaskStatus::Terhambat],
        ] as [$title, $start, $due, $status]) {
            $this->task($project, ['title' => $title, 'start_date' => $start, 'due_date' => $due, 'status' => $status]);
        }

        $this->actingAs($project->manager)->get('/proyek')->assertInertia(fn (Page $page) => $page
            ->where('projects.0.steps', fn ($steps) => $steps->pluck('state')->all() === ['selesai', 'terlambat', 'berjalan', 'terhambat', 'belum'])
            ->where('projects.0.steps.1', ['title' => 'Lewat', 'phase' => $project->tasks()->value('phase'), 'due' => '2026-12-22', 'state' => 'terlambat'])
            ->where('projects.0.next', fn ($next) => $next->pluck('title')->all() === ['Lewat', 'Hari ini', 'Terhambat'])
            ->where('projects.0.next.0.canUpdate', true));
        $this->actingAs($this->user(Role::KepalaIct))->get('/proyek')
            ->assertInertia(fn (Page $page) => $page->where('projects.0.next.0.canUpdate', false));
    }

    public function test_the_main_problem_is_the_latest_task_and_then_the_blocked_one(): void
    {
        $project = $this->project();
        $late = $this->task($project, ['title' => 'Lewat', 'due_date' => '2026-12-22']);
        $this->task($project, ['title' => 'Terhambat', 'status' => TaskStatus::Terhambat]);
        $this->actingAs($project->manager)->get("/proyek/$project->id")->assertInertia(fn (Page $page) => $page->where('project.problem.id', $late->id));

        $late->update(['status' => TaskStatus::Selesai]);
        $this->get('/proyek')->assertInertia(fn (Page $page) => $page->where('projects.0.problem.title', 'Terhambat'));
        $project->tasks()->update(['status' => TaskStatus::Selesai]);
        $this->get('/proyek')->assertInertia(fn (Page $page) => $page->where('projects.0.problem', null));
    }

    public function test_a_card_shows_the_next_meeting_and_waiting_requests(): void
    {
        $project = $this->project();
        foreach ([
            ['meeting', '2026-12-20 09:00'], // sudah lewat
            ['event', '2026-12-24 09:00'], // bukan meeting
            ['meeting', '2027-01-05 09:00'],
            ['meeting', '2026-12-28 09:00'],
        ] as [$type, $start]) {
            CalendarEvent::create([
                'project_id' => $project->id, 'created_by' => $project->manager_id, 'type' => $type, 'title' => 'Rapat',
                'starts_at' => $start, 'ends_at' => substr($start, 0, 10).' 10:00',
            ]);
        }
        $project->approvals()->create([
            'requested_by' => $project->manager_id, 'type' => ApprovalType::Jadwal, 'status' => 'menunggu',
            'old_value' => '2027-01-31', 'new_value' => '2027-02-28', 'reason' => 'Hujan',
        ]);

        $this->actingAs($project->manager)->get('/proyek')->assertInertia(fn (Page $page) => $page
            ->where('projects.0.meeting', '2026-12-28 09:00')->where('projects.0.waiting', 1));
    }
}
