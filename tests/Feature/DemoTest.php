<?php

namespace Tests\Feature;

use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Approval;
use App\Models\Notice;
use App\Models\Project;
use App\Models\ProjectLog;
use App\Models\Task;
use App\Models\Unit;
use App\Models\User;
use App\Support\DemoData;
use App\Support\Forecast;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

class DemoTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['projectx.demo' => true]);
        DemoData::seed();
    }

    private function as(string $name): static
    {
        return $this->actingAs(User::where('email', "$name@projectx.test")->sole());
    }

    public function test_sample_data_always_shows_every_condition(): void
    {
        foreach (['2026-12-23', '2027-03-01', '2028-02-29'] as $day) {
            $this->travelTo("$day 09:00:00");
            DemoData::reset();
            $projects = Project::withHealth()->get();
            $this->assertEqualsCanonicalizing(['terlambat', 'berisiko', 'sesuai'], $projects->map->condition()->filter()->unique()->all());
            $this->assertTrue($projects->contains(fn ($p) => $p->overBudget()));
            $this->assertSame(12, $projects->firstWhere('name', 'Gudang Distribusi Kariango')->daysLate());
        }
    }

    public function test_sample_tasks_obey_the_date_rules(): void
    {
        foreach (Task::with('project.members')->get() as $task) {
            $this->assertTrue($task->start_date->gte($task->project->start_date), $task->title);
            $this->assertTrue($task->due_date->lte($task->project->end_date) && $task->due_date->gte($task->start_date), $task->title);
            $this->assertTrue($task->project->members->contains($task->assignee_id), $task->title);
        }
    }

    public function test_sample_costs_and_dependencies_are_consistent(): void
    {
        foreach (Project::with(['tasks.dependencies', 'expenses', 'budgetItems', 'risks.owner', 'members'])->get() as $project) {
            $this->assertSame($project->spent, $project->expenses->sum('amount'), $project->name);
            $this->assertContains($project->budgetItems->sum('amount'), [0, $project->budget], $project->name);
            foreach ($project->expenses as $expense) {
                $this->assertTrue($expense->spent_on->between($project->start_date, today()), "$project->name: $expense->note");
            }
            foreach ($project->tasks as $task) {
                $this->assertTrue($task->status === TaskStatus::Belum || $task->status === TaskStatus::Terhambat || $task->waitingFor()->isEmpty(), "$project->name: $task->title");
            }
            foreach ($project->risks as $risk) {
                $this->assertTrue($project->members->contains($risk->owner_id), "$project->name: $risk->title");
            }
            $this->assertTrue($project->status !== ProjectStatus::Berjalan || $project->risks->isNotEmpty(), $project->name);
        }
        // Alur demo: baja yang terlambat menggeser perkiraan selesainya gudang.
        $this->assertNotNull(Forecast::of(Project::with('tasks.dependencies')->firstWhere('name', 'Gudang Distribusi Kariango'))['end']);
    }

    public function test_sample_approvals_are_requested_before_they_are_decided(): void
    {
        $this->assertSame(4, Approval::whereColumn('created_at', '<', 'decided_at')->count());
        $this->assertSame(0, Approval::whereColumn('created_at', '>=', 'decided_at')->count());
    }

    public function test_every_unit_can_run_its_own_projects(): void
    {
        $this->assertSame('Korporat', Unit::where('name', 'Departemen ICT')->sole()->sector);
        $this->assertSame(21, Unit::count());
        foreach (Unit::all() as $unit) {
            $roles = User::where('unit_id', $unit->id)->get()->map->role;
            $this->assertContains(Role::KepalaUnit, $roles, $unit->name);
            $this->assertContains(Role::Manajer, $roles, $unit->name);
            $this->assertTrue(Project::where('unit_id', $unit->id)->exists(), $unit->name);
        }
        foreach (Project::with('manager')->get() as $project) {
            $this->assertSame($project->unit_id, $project->manager->unit_id, $project->name);
        }
    }

    public function test_every_sample_member_has_a_role(): void
    {
        $missing = Project::with('members')->get()->flatMap(fn (Project $p) => $p->members
            ->filter(fn ($m) => $m->id !== $p->manager_id && ! $m->pivot->duty)->map(fn ($m) => "$p->name: $m->name"));
        $this->assertSame([], $missing->all());
    }

    public function test_seeding_again_keeps_the_projects(): void
    {
        $before = Project::pluck('id');
        DemoData::seed();
        $this->assertEquals($before, Project::pluck('id'));
    }

    public function test_someone_is_overloaded(): void
    {
        $this->as('syamsul')->get('/tugas')->assertInertia(fn (Page $page) => $page
            ->where('people.0.name', 'Irfan Maulana')->where('people.0.active', fn ($n) => $n >= Task::OVERLOAD));
    }

    public function test_the_demo_story(): void
    {
        $id = Project::where('name', 'Gudang Distribusi Kariango')->value('id');
        $this->as('nurhayati')->post("/proyek/$id/feedback", ['body' => 'Apa rencananya?'])->assertSessionHasNoErrors();
        $this->as('rahmat')->get("/proyek/$id")->assertSee('Apa rencananya?');
        $this->post("/proyek/$id/pengajuan", ['type' => 'jadwal', 'new_value' => today()->addDays(56)->toDateString(), 'reason' => 'Baja terlambat'])
            ->assertSessionHasNoErrors();
        $approval = Project::find($id)->approvals()->sole();
        // Mundur 21 dari 155 hari melewati batas 10%, jadi Direksi ikut memutuskan.
        foreach (['syamsul', 'nurhayati'] as $decider) {
            $this->as($decider)->post("/persetujuan/{$approval->id}", ['approve' => true])->assertSessionHasNoErrors();
        }
        $this->as('nurhayati')->get("/proyek/$id")->assertInertia(fn (Page $page) => $page
            ->where('project.condition', 'berisiko')->where('project.end', today()->addDays(56)->toDateString()));
    }

    public function test_quick_login_follows_demo_mode(): void
    {
        foreach (DemoData::QUICK_LOGIN as $email) {
            $this->post('/demo/masuk', ['email' => $email])->assertRedirect('/');
            $this->assertAuthenticatedAs(User::where('email', $email)->sole());
        }
        // Setiap unit punya akun contoh sendiri, tetapi akun asli tidak bisa dimasuki tanpa kata sandi.
        $this->post('/demo/masuk', ['email' => 'anwar@projectx.test'])->assertRedirect('/');
        $this->get('/')->assertInertia(fn (Page $page) => $page->where('user.unit', 'Departemen ICT')
            ->where('projects', fn ($projects) => $projects->isNotEmpty() && $projects->every(fn ($p) => $p['unit'] === 'Departemen ICT')));
        $real = $this->user(Role::Direksi);
        $this->post('/demo/masuk', ['email' => $real->email])->assertSessionHasErrors('email');

        config(['projectx.demo' => false]);
        $this->post('/demo/masuk', ['email' => DemoData::QUICK_LOGIN[0]])->assertNotFound();
        $this->as('nurhayati')->post('/demo/reset')->assertNotFound();
        auth()->logout();
        $this->get('/masuk')->assertInertia(fn (Page $page) => $page->where('accounts', []));
    }

    public function test_a_project_with_a_pending_request_cannot_be_closed(): void
    {
        $project = Project::where('name', 'Jembatan Timbang Digital')->sole();
        $project->tasks()->update(['status' => TaskStatus::Selesai, 'checked_at' => now()]);
        $project->risks()->update(['status' => 'ditutup']);
        $done = ['reason' => 'Siap dipakai'];

        $this->as('suriani')->post("/proyek/{$project->id}/selesai", $done)->assertSessionHasErrors('project');
        $this->assertSame(ProjectStatus::Berjalan, $project->fresh()->status);

        foreach (['amir' => 'Pengajuan disetujui dan diteruskan ke Direksi.', 'nurhayati' => 'Pengajuan disetujui.'] as $decider => $message) {
            $this->as($decider)->post('/persetujuan/'.$project->approvals()->sole()->id, ['approve' => true])->assertSessionHas('message', $message);
        }
        $this->as('suriani')->post("/proyek/{$project->id}/selesai", $done)->assertSessionHasNoErrors();
        $this->as('amir')->post('/persetujuan/'.$project->approvals()->latest('id')->first()->id, ['approve' => true])->assertSessionHas('message', 'Pengajuan disetujui.');
        $this->assertSame(ProjectStatus::Selesai, $project->fresh()->status);
    }

    public function test_errors_are_shown_in_the_app(): void
    {
        $this->as('irfan')->get('/proyek/999999')->assertNotFound()
            ->assertInertia(fn (Page $page) => $page->component('error')->where('status', 404));
        $this->get('/tidak-ada')->assertNotFound()->assertInertia(fn (Page $page) => $page->component('error'));
    }

    public function test_only_direksi_resets_and_stays_logged_in(): void
    {
        $count = Project::count();
        Project::query()->update(['status' => ProjectStatus::Selesai]);
        $this->as('syamsul')->post('/demo/reset')->assertForbidden();
        $this->as('nurhayati')->post('/demo/reset')->assertRedirect('/');
        $this->get('/')->assertOk();
        $this->assertSame($count, Project::count());
        $this->assertGreaterThan(0, Project::where('status', ProjectStatus::Berjalan)->count());
    }

    public function test_sample_history_is_never_in_the_future(): void
    {
        $this->assertSame(0, ProjectLog::where('created_at', '>', now())->count());
        $this->assertSame(0, Notice::where('created_at', '>', now())->count());
        // Setiap peran di alur demo punya sesuatu yang baru.
        foreach (DemoData::QUICK_LOGIN as $email) {
            $this->actingAs(User::where('email', $email)->sole())->get('/notifikasi')->assertInertia(fn (Page $page) => $page->has('notices.0'));
        }
    }

    public function test_every_role_opens_every_screen(): void
    {
        $id = Project::where('name', 'Gudang Distribusi Kariango')->value('id');
        $task = Project::find($id)->tasks()->value('id');
        $meeting = Project::find($id)->events()->whereNotNull('minutes_at')->value('id');
        $document = Project::find($id)->documents()->whereNotNull('path')->value('id');
        foreach (['nurhayati', 'syamsul', 'rahmat', 'irfan', 'ridwan'] as $name) {
            foreach (['/', '/proyek', "/proyek/$id", "/proyek/$id/tim", "/proyek/$id/riwayat", "/proyek/$id/timeline", "/proyek/$id/anggaran", "/proyek/$id/risiko", "/proyek/$id/laporan", "/proyek/$id/meeting/$meeting", "/proyek/$id/tugas/$task", '/tugas', '/kalender', '/persetujuan', '/notifikasi', '/laporan', '/cari?q=gudang', '/proyek/ekspor', "/proyek/$id/ekspor", "/proyek/$id/dokumen/$document"] as $url) {
                $this->as($name)->get($url)->assertOk();
            }
        }
    }
}
