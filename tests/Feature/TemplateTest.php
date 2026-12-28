<?php

namespace Tests\Feature;

use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Notice;
use App\Models\Project;
use App\Models\ProjectTemplate;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

class TemplateTest extends TestCase
{
    /** Proyek 100 hari dengan dua tugas berurutan, rincian anggaran, dan satu risiko. */
    private function source(): Project
    {
        $project = $this->project(['start_date' => '2026-09-01', 'end_date' => '2026-12-10', 'budget' => 1_000_000]);
        $first = $this->task($project, ['title' => 'Survei', 'start_date' => '2026-09-01', 'due_date' => '2026-09-21', 'status' => TaskStatus::Selesai]);
        $second = $this->task($project, ['title' => 'Pondasi', 'phase' => 'Pelaksanaan', 'start_date' => '2026-09-21', 'due_date' => '2026-12-10']);
        $second->dependencies()->attach($first);
        $project->budgetItems()->create(['category' => 'Material', 'amount' => 600_000]);
        $project->risks()->create(['title' => 'Hujan', 'likelihood' => 2, 'impact' => 3, 'mitigation' => 'Atur ulang jadwal', 'owner_id' => $project->manager_id]);

        return $project;
    }

    private function saved(): ProjectTemplate
    {
        $source = $this->source();
        $this->actingAs($source->manager)->post("/proyek/$source->id/template", ['name' => 'Gudang standar'])->assertSessionHasNoErrors();

        return ProjectTemplate::where('name', 'Gudang standar')->sole();
    }

    public function test_an_approved_proposal_is_filled_from_its_template(): void
    {
        $template = $this->saved();
        $manager = $this->user(Role::Manajer, $this->unit());
        $this->actingAs($manager)->post('/proyek', [
            'name' => 'Gudang dua', 'description' => 'Gudang baru', 'start_date' => '2027-01-01', 'end_date' => '2027-02-20',
            'budget' => 2_000_000, 'manager_id' => $manager->id, 'reason' => 'Kapasitas penuh', 'template_id' => $template->id,
        ])->assertSessionHasNoErrors();
        $project = Project::where('name', 'Gudang dua')->sole();
        $this->assertSame(0, $project->tasks()->count());

        // Template yang sedang dipilih pengajuan tidak bisa dihapus.
        $this->delete("/proyek/template/$template->id")->assertForbidden();
        $this->actingAs($template->creator)->delete("/proyek/template/$template->id")->assertSessionHasErrors('template');

        $approval = $project->approvals()->sole();
        $this->actingAs($this->user(Role::KepalaUnit, $this->unit()))->post("/persetujuan/$approval->id", ['approve' => true])->assertRedirect();
        $this->assertSame(0, $project->tasks()->count());
        $this->actingAs($this->user(Role::Direksi))->post("/persetujuan/$approval->id", ['approve' => true])->assertRedirect();
        $project->refresh();
        $this->assertSame(ProjectStatus::Persiapan, $project->status);
        [$survey, $base] = $project->tasks()->orderBy('id')->get();
        // 100 hari dimampatkan menjadi 50 hari.
        $this->assertSame(['2027-01-01', '2027-01-11'], [$survey->start_date->toDateString(), $survey->due_date->toDateString()]);
        $this->assertSame(['2027-01-11', '2027-02-20'], [$base->start_date->toDateString(), $base->due_date->toDateString()]);
        $this->assertSame([$survey->id], $base->dependencies->pluck('id')->all());
        $this->assertSame([$manager->id, TaskStatus::Belum], [$survey->assignee_id, $survey->status]);
        $this->assertSame(1_200_000, $project->budgetItems()->sole()->amount);
        $this->assertSame($manager->id, $project->risks()->sole()->owner_id);

        $this->actingAs($template->creator)->delete("/proyek/template/$template->id")->assertSessionHasNoErrors();
        $this->assertNull($project->refresh()->template_id);
        $this->assertSame(2, $project->tasks()->count());
    }

    public function test_a_late_start_never_schedules_tasks_in_the_past(): void
    {
        $template = $this->saved();
        $project = $this->project(['start_date' => '2026-12-01', 'end_date' => '2027-01-31']);
        $this->actingAs($project->manager)->post("/proyek/$project->id/pakai-template", ['template_id' => $template->id])->assertSessionHasNoErrors();
        $this->assertSame('2026-12-23', $project->tasks()->min('start_date') ? $project->tasks()->orderBy('start_date')->first()->start_date->toDateString() : null);
        $this->assertSame('2027-01-31', $project->tasks()->orderByDesc('due_date')->first()->due_date->toDateString());
        // Proyek yang sudah berisi tidak bisa ditimpa.
        $this->post("/proyek/$project->id/pakai-template", ['template_id' => $template->id])->assertSessionHasErrors('template_id');
        $this->assertSame(2, $project->tasks()->count());
    }

    public function test_standard_templates_can_all_be_applied(): void
    {
        $this->assertSame(4, ProjectTemplate::whereNull('unit_id')->count());
        foreach (ProjectTemplate::whereNull('unit_id')->get() as $template) {
            $project = $this->project(['name' => $template->name, 'start_date' => '2026-12-23', 'end_date' => '2026-12-30', 'budget' => 333_333_333]);
            $template->applyTo($project, $project->manager);
            $this->assertCount(count($template->content['tasks']), $project->tasks);
            $this->assertLessThanOrEqual($project->budget, $project->budgetItems()->sum('amount'));
            foreach ($project->tasks as $task) {
                $this->assertTrue($task->start_date <= $task->due_date && $task->due_date <= $project->end_date, $task->title);
                $this->assertFalse($task->loops($task->dependencies->pluck('id')->all()), $task->title);
            }
        }
    }

    public function test_templates_stay_inside_the_unit(): void
    {
        $template = $this->saved();
        $other = $this->user(Role::Manajer, $this->unit('Kalla Toyota'));
        $this->actingAs($other)->get('/proyek/template')->assertInertia(fn (Page $page) => $page->has('templates', 4));
        $this->delete("/proyek/template/$template->id")->assertForbidden();
        $project = $this->project(['unit_id' => $other->unit_id, 'manager_id' => $other->id]);
        $this->post("/proyek/$project->id/pakai-template", ['template_id' => $template->id])->assertSessionHasErrors('template_id');
        $this->post('/proyek', ['name' => 'Coba', 'start_date' => '2027-01-01', 'end_date' => '2027-02-20', 'budget' => 1, 'manager_id' => $other->id, 'reason' => 'Coba', 'template_id' => $template->id])->assertSessionHasErrors('template_id');

        // Kepala unit boleh menghapus, template bawaan tidak bisa dihapus siapa pun.
        $head = $this->user(Role::KepalaUnit, $this->unit());
        $this->actingAs($head)->get('/proyek/template')->assertInertia(fn (Page $page) => $page->has('templates', 5));
        $this->delete('/proyek/template/'.ProjectTemplate::whereNull('unit_id')->value('id'))->assertForbidden();
        $this->delete("/proyek/template/$template->id")->assertSessionHasNoErrors();

        foreach ([Role::Direksi, Role::Pemantau, Role::Anggota] as $role) {
            $this->actingAs($this->user($role, $role === Role::Anggota ? $this->unit() : null))->get('/proyek/template')->assertForbidden();
        }
    }

    public function test_only_the_manager_or_unit_head_saves_a_template(): void
    {
        $source = $this->source();
        $url = "/proyek/$source->id/template";
        $this->actingAs($source->tasks()->first()->assignee)->post($url, ['name' => 'X'])->assertForbidden();
        $this->actingAs($this->user(Role::KepalaUnit, $this->unit()))->post($url, ['name' => 'X'])->assertSessionHasNoErrors();
        $this->post($url, ['name' => 'X'])->assertSessionHasErrors('name');
        $empty = $this->project();
        $this->actingAs($empty->manager)->post("/proyek/$empty->id/template", ['name' => 'Kosong'])->assertForbidden();
        $this->assertSame(0, Notice::where('title', 'like', '%template%')->count());
    }
}
