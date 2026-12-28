<?php

namespace Tests\Feature;

use App\Enums\ApprovalType;
use App\Enums\TaskStatus;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** Hari ini Rabu, 23 Desember 2026. */
class ProjectListTest extends TestCase
{
    public function test_a_card_shows_every_step_and_the_main_problem(): void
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
            ->where('projects.0.problem.title', 'Lewat'));
        $late = $project->tasks()->firstWhere('title', 'Lewat');
        $this->get("/proyek/$project->id")->assertInertia(fn (Page $page) => $page->where('problem', $late->id));

        // Tanpa yang lewat dari rencana, yang terhambat menjadi masalah utamanya.
        $late->update(['status' => TaskStatus::Selesai]);
        $this->get('/proyek')->assertInertia(fn (Page $page) => $page->where('projects.0.problem.title', 'Terhambat'));
        $project->tasks()->update(['status' => TaskStatus::Selesai]);
        $this->get('/proyek')->assertInertia(fn (Page $page) => $page->where('projects.0.problem', null));
    }

    public function test_a_card_shows_waiting_requests(): void
    {
        $project = $this->project();
        $project->approvals()->create([
            'requested_by' => $project->manager_id, 'type' => ApprovalType::Jadwal, 'status' => 'menunggu',
            'old_value' => '2027-01-31', 'new_value' => '2027-02-28', 'reason' => 'Hujan',
        ]);

        $this->actingAs($project->manager)->get('/proyek')->assertInertia(fn (Page $page) => $page->where('projects.0.waiting', 1));
    }
}
