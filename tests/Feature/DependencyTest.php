<?php

namespace Tests\Feature;

use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Notice;
use App\Models\Project;
use App\Models\Task;
use App\Support\Forecast;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

class DependencyTest extends TestCase
{
    private function form(Task $task, array $before): array
    {
        return ['phase' => $task->phase, 'title' => $task->title, 'assignee_id' => $task->assignee_id, 'start_date' => $task->start_date->toDateString(), 'due_date' => $task->due_date->toDateString(), 'depends_on' => $before];
    }

    private function forecast(Project $project): array
    {
        return Forecast::of(Project::withHealth()->with('tasks.dependencies')->find($project->id));
    }

    public function test_a_waiting_task_starts_only_after_the_others_are_done(): void
    {
        $project = $this->project();
        $this->actingAs($project->manager);
        $first = $this->task($project, ['title' => 'Pondasi']);
        $second = $this->task($project, ['title' => 'Izin', 'due_date' => '2027-01-05']);
        $next = $this->task($project, ['title' => 'Rangka', 'status' => TaskStatus::Belum]);
        $url = "/proyek/$project->id/tugas";
        $this->put("$url/$next->id", $this->form($next, [$first->id, $second->id]))->assertSessionHasNoErrors();
        $this->assertSame('Menunggu Izin, Pondasi', $project->logs()->sole()->detail);

        foreach (['berjalan', 'selesai'] as $status) {
            $this->patch("$url/$next->id/status", ['status' => $status])->assertSessionHasErrors('status');
        }
        $this->patch("$url/$next->id/status", ['status' => 'terhambat', 'blocked_reason' => 'Hujan'])->assertSessionHasNoErrors();
        $this->patch("$url/$next->id/status", ['status' => 'belum'])->assertSessionHasNoErrors();

        $told = fn () => Notice::where('user_id', $next->assignee_id)->where('title', 'Tugas bisa dimulai: Rangka')->count();
        $this->patch("$url/$first->id/status", ['status' => 'selesai'])->assertSessionHasNoErrors();
        $this->assertSame(0, $told());
        $this->patch("$url/$second->id/status", ['status' => 'selesai'])->assertSessionHasNoErrors();
        $this->assertSame(1, $told());
        $this->patch("$url/$next->id/status", ['status' => 'berjalan'])->assertSessionHasNoErrors();
    }

    public function test_tasks_cannot_wait_for_each_other(): void
    {
        $project = $this->project();
        $this->actingAs($project->manager);
        [$a, $b, $c] = [$this->task($project), $this->task($project), $this->task($project)];
        $save = fn (Task $task, array $before) => $this->put("/proyek/$project->id/tugas/$task->id", $this->form($task, $before));

        $save($b, [$a->id])->assertSessionHasNoErrors();
        $save($c, [$b->id])->assertSessionHasNoErrors();
        $save($a, [$c->id])->assertSessionHasErrors('depends_on');
        $save($a, [$a->id])->assertSessionHasErrors('depends_on');
        $save($a, [$this->task($this->project())->id])->assertSessionHasErrors('depends_on.0');
        $this->assertSame([], $a->dependencies()->pluck('tasks.id')->all());

        // Formulir tanpa ketergantungan tidak menghapus yang sudah ada, daftar kosong menghapusnya.
        $this->put("/proyek/$project->id/tugas/$c->id", collect($this->form($c, []))->except('depends_on')->all())->assertSessionHasNoErrors();
        $this->assertSame(1, $c->dependencies()->count());
        $save($c, [])->assertSessionHasNoErrors();
        $this->assertSame(0, $c->dependencies()->count());
    }

    public function test_a_delay_moves_every_task_behind_it(): void
    {
        $project = $this->project(['end_date' => '2027-01-10']); // hari ini 23 Desember
        $belum = ['status' => TaskStatus::Belum];
        $late = $this->task($project, ['title' => 'Baja', 'start_date' => '2026-12-05', 'due_date' => '2026-12-18']);
        $roof = $this->task($project, $belum + ['title' => 'Atap', 'start_date' => '2026-12-19', 'due_date' => '2026-12-30']);
        $shelf = $this->task($project, $belum + ['title' => 'Rak', 'start_date' => '2026-12-31', 'due_date' => '2027-01-08']);
        $free = $this->task($project, $belum + ['title' => 'Listrik', 'start_date' => '2027-01-02', 'due_date' => '2027-01-05']);
        $roof->dependencies()->attach($late);
        $shelf->dependencies()->attach($roof);
        $free->dependencies()->attach($late);

        // Baja paling cepat selesai hari ini, jadi Atap mundur 4 hari sampai 3 Januari, dan Rak 3 hari sampai 11 Januari.
        $this->assertSame([
            'tasks' => [
                $roof->id => ['days' => 4, 'due' => '2027-01-03', 'cause' => 'Baja'],
                $shelf->id => ['days' => 3, 'due' => '2027-01-11', 'cause' => 'Atap'],
            ],
            'end' => '2027-01-11',
            'root' => $late->id,
        ], $this->forecast($project));

        $late->update(['status' => TaskStatus::Selesai]);
        $roof->update(['status' => TaskStatus::Berjalan]);
        $this->assertSame(['tasks' => [], 'end' => null, 'root' => null], $this->forecast($project));

        $late->update(['status' => TaskStatus::Terhambat]);
        $project->update(['status' => ProjectStatus::Ditunda]);
        $this->assertSame(['tasks' => [], 'end' => null, 'root' => null], $this->forecast($project));
    }

    public function test_the_task_page_shows_both_directions(): void
    {
        $project = $this->project();
        $first = $this->task($project, ['title' => 'Pondasi']);
        $next = $this->task($project, ['title' => 'Rangka', 'status' => TaskStatus::Belum]);
        $next->dependencies()->attach($first);
        $this->actingAs($project->manager)->get($first->url())->assertInertia(fn (Page $page) => $page->where('after.0.title', 'Rangka')->has('before', 0)->has('others', 1));
        $this->get($next->url())
            ->assertInertia(fn (Page $page) => $page->where('before.0.title', 'Pondasi')->where('task.waitingFor', ['Pondasi']));
    }

    public function test_risks_are_kept_and_reach_their_owner(): void
    {
        $project = $this->project();
        $owner = $this->user(Role::Anggota);
        $project->members()->attach($owner);
        $url = "/proyek/$project->id/risiko";
        $form = ['title' => 'Baja terlambat', 'likelihood' => 2, 'impact' => 3, 'mitigation' => 'Pemasok cadangan', 'owner_id' => $owner->id];

        $this->actingAs($project->manager)->post($url, $form)->assertSessionHasNoErrors();
        $risk = $project->risks()->sole();
        $this->assertSame(1, Notice::where('user_id', $owner->id)->where('kind', 'risiko')->count());
        $this->post($url, ['owner_id' => $this->user(Role::Anggota)->id, 'impact' => 4] + $form)->assertSessionHasErrors(['owner_id', 'impact']);
        $this->delete("/proyek/$project->id/tim/$owner->id")->assertSessionHasErrors('member');

        $this->patch("$url/$risk->id", ['status' => 'terjadi'] + $form)->assertSessionHasNoErrors();
        $this->patch("$url/$risk->id", ['status' => 'terjadi'] + $form);
        $this->patch("$url/$risk->id", ['status' => 'ditutup', 'impact' => 1] + $form);
        $this->assertSame(['mencatat risiko Baja terlambat', 'menandai risiko Baja terlambat sudah terjadi', 'menutup risiko Baja terlambat'], $project->logs()->orderBy('id')->pluck('text')->all());
        $this->get($url)->assertInertia(fn (Page $page) => $page->where('risks.0.status', 'ditutup')->where('risks.0.level', 'rendah'));
        $this->delete("/proyek/$project->id/tim/$owner->id")->assertSessionHasNoErrors();
        $this->delete("$url/$risk->id");
        $this->assertSame(0, $project->risks()->count());
    }
}
