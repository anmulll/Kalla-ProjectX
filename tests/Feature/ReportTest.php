<?php

namespace Tests\Feature;

use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

class ReportTest extends TestCase
{
    public function test_the_recap_only_covers_what_the_reader_may_see(): void
    {
        [$mine, $other] = [$this->unit(), $this->unit('Lain')];
        $project = $this->project(['unit_id' => $mine->id]);
        $this->project(['unit_id' => $other->id]);
        $this->project(['unit_id' => $mine->id, 'status' => ProjectStatus::Selesai]);
        $this->approval($project, ApprovalType::Jadwal, '2027-06-01');

        $this->actingAs($this->user(Role::KepalaUnit, $mine))->get('/laporan')->assertInertia(fn (Page $page) => $page
            ->component('report-units')->has('projects', 1)->where('projects.0.name', $project->name)->has('waiting', 1));
        $this->actingAs($this->user(Role::KepalaUnit, $other))->get('/laporan')->assertInertia(fn (Page $page) => $page->has('projects', 1)->has('waiting', 0));
        $this->actingAs($this->user(Role::Direksi))->get('/laporan')->assertInertia(fn (Page $page) => $page->has('projects', 2));
    }

    public function test_a_project_report_needs_access_to_the_project(): void
    {
        $project = $this->project();
        $this->task($project, ['title' => 'Kedua', 'start_date' => '2026-12-20']);
        $this->task($project, ['title' => 'Pertama', 'start_date' => '2026-12-05']);
        $this->actingAs($this->user(Role::Anggota))->get("/proyek/$project->id/laporan")->assertForbidden();
        $this->actingAs($project->manager)->get("/proyek/$project->id/laporan")->assertInertia(fn (Page $page) => $page
            ->component('report-project')->where('project.name', $project->name)->where('tasks.0.title', 'Pertama')->where('tasks.1.title', 'Kedua')->where('meeting', null));
    }
}
