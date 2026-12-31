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
use App\Models\TaskLog;
use App\Models\Unit;
use App\Models\User;
use App\Support\DemoData;
use App\Support\Forecast;
use App\Support\Workload;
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
            $this->assertEqualsCanonicalizing(['terlambat', 'berisiko', 'sesuai'], $projects->map->condition()->filter()->unique()->values()->all());
            $this->assertTrue($projects->contains(fn ($p) => $p->overBudget()));
            $this->assertSame(12, $projects->firstWhere('name', 'Sistem Gudang Terpadu')->daysLate());
        }
    }

    public function test_sample_data_fills_every_chart(): void
    {
        foreach (['2026-12-31', '2027-03-17'] as $day) {
            $this->travelTo("$day 16:00:00");
            DemoData::reset();
            $running = fn ($query) => $query->where('status', ProjectStatus::Berjalan);

            // Heatmap Tim: setiap orang ICT punya jam dalam lima hari kerja, dan ada yang melewati kapasitas.
            $people = User::whereNotIn('role', [Role::Pengguna, Role::KepalaIct])->get();
            $hours = Workload::hours($people, Workload::days(5));
            $this->assertCount($people->count(), $hours, "$day: orang tanpa jam");
            $this->assertGreaterThan(8, collect($hours)->flatten()->max(), "$day: tidak ada yang over capacity");

            // Trend Kinerja: lima bulan penuh terakhir punya tugas yang jatuh tempo.
            foreach (range(1, 5) as $n) {
                $month = today()->startOfMonth()->subMonths($n);
                $this->assertGreaterThanOrEqual(3, Task::whereHas('project', fn ($q) => $q->whereIn('status', [ProjectStatus::Berjalan, ProjectStatus::Selesai]))
                    ->whereBetween('planned_due_date', [$month, $month->copy()->endOfMonth()])->count(), "$day: bulan $month");
            }

            // Aktivitas Dashboard: tujuh hari terakhir tidak ada yang kosong.
            foreach (range(0, 6) as $ago) {
                $this->assertTrue(TaskLog::whereDate('created_at', today()->subDays($ago))->whereHas('task.project', $running)->exists(), "$day: $ago hari lalu");
            }

            // Grafik deadline Overview: setiap minggu dari tiga minggu lalu sampai enam minggu ke depan terisi.
            foreach (range(-3, 6) as $n) {
                $monday = today()->startOfWeek()->addWeeks($n);
                $this->assertTrue(Task::whereHas('project', $running)->whereBetween('planned_due_date', [$monday, $monday->copy()->endOfWeek()])->exists(), "$day: minggu $n");
            }

            // Alur manajer: ada hasil yang dikembalikan dan ada yang menunggu diperiksa.
            $this->assertTrue(Task::whereNotNull('returned_reason')->exists());
            $this->assertTrue(Task::where('status', TaskStatus::Selesai)->whereNull('checked_at')->whereHas('project', $running)->exists());
            $this->assertLessThanOrEqual(3, Approval::whereNotNull('decided_at')->get()->avg(fn (Approval $a) => $a->created_at->diffInDays($a->decided_at)));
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
        // Alur demo: pemindai yang terlambat menggeser perkiraan selesainya gudang.
        $this->assertNotNull(Forecast::of(Project::with('tasks.dependencies')->firstWhere('name', 'Sistem Gudang Terpadu'))['end']);
    }

    public function test_sample_approvals_are_requested_before_they_are_decided(): void
    {
        $this->assertSame(11, Approval::whereColumn('created_at', '<', 'decided_at')->count());
        $this->assertSame(0, Approval::whereColumn('created_at', '>=', 'decided_at')->count());
    }

    public function test_only_ict_people_work_on_the_sample_projects(): void
    {
        $this->assertSame(21, Unit::count());
        $people = Project::with('members')->get()->flatMap->members;
        $this->assertSame([], $people->filter(fn (User $u) => ! $u->role->joinsTeams() || $u->unit_id)->pluck('name')->all());
        // Setiap pengguna contoh punya sesuatu untuk dilihat, termasuk proyek unitnya sendiri.
        foreach (User::where('role', Role::Pengguna)->get() as $user) {
            $this->assertTrue(Project::visibleTo($user)->where('unit_id', $user->unit_id)->exists() || $user->unit->name === 'Kalla Beton', $user->name);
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
        $this->as('anwar')->get('/tugas')->assertInertia(fn (Page $page) => $page
            ->where('people.0.name', 'Irfan Maulana')->where('people.0.active', fn ($n) => $n >= Task::OVERLOAD));
    }

    public function test_the_demo_story(): void
    {
        $id = Project::where('name', 'Sistem Gudang Terpadu')->value('id');
        $this->as('syamsul')->post("/proyek/$id/feedback", ['body' => 'Apa rencananya?'])->assertSessionHasNoErrors();
        $this->as('rahmat')->get("/proyek/$id")->assertSee('Apa rencananya?');
        $this->post("/proyek/$id/pengajuan", ['type' => 'jadwal', 'new_value' => today()->addDays(56)->toDateString(), 'reason' => 'Pemindai terlambat'])
            ->assertSessionHasNoErrors();
        $approval = Project::find($id)->approvals()->sole();
        $this->as('anwar')->post("/persetujuan/{$approval->id}", ['approve' => true])->assertSessionHasNoErrors();
        $this->as('anwar')->get("/proyek/$id")->assertInertia(fn (Page $page) => $page
            ->where('project.condition', 'berisiko')->where('project.end', today()->addDays(56)->toDateString()));
    }

    public function test_quick_login_follows_demo_mode(): void
    {
        foreach (DemoData::QUICK_LOGIN as $email) {
            $this->post('/demo/masuk', ['email' => $email])->assertRedirect('/');
            $this->assertAuthenticatedAs(User::where('email', $email)->sole());
        }
        // Akun contoh lain bisa dipilih, tetapi akun asli tidak bisa dimasuki tanpa kata sandi.
        $this->post('/demo/masuk', ['email' => 'fitriani@projectx.test'])->assertRedirect('/');
        $this->get('/')->assertInertia(fn (Page $page) => $page->where('user.unit', 'Kalla Toyota')
            ->where('projects', fn ($projects) => $projects->pluck('unit')->unique()->sort()->values()->all() === ['Kalla Toyota', 'Semua unit']));
        $real = $this->user(Role::KepalaIct);
        $this->post('/demo/masuk', ['email' => $real->email])->assertSessionHasErrors('email');

        config(['projectx.demo' => false]);
        $this->post('/demo/masuk', ['email' => DemoData::QUICK_LOGIN[0]])->assertNotFound();
        $this->as('anwar')->post('/demo/reset')->assertNotFound();
        auth()->logout();
        $this->get('/masuk')->assertInertia(fn (Page $page) => $page->where('accounts', []));
    }

    public function test_a_project_with_a_pending_request_cannot_be_closed(): void
    {
        $project = Project::where('name', 'Pemantauan Debit Air Otomatis')->sole();
        $project->tasks()->update(['status' => TaskStatus::Selesai, 'checked_at' => now()]);
        $project->risks()->update(['status' => 'ditutup']);
        $done = ['reason' => 'Siap dipakai'];

        $this->as('fikri')->post("/proyek/{$project->id}/selesai", $done)->assertSessionHasErrors('project');
        $this->assertSame(ProjectStatus::Berjalan, $project->fresh()->status);

        $this->as('anwar')->post('/persetujuan/'.$project->approvals()->sole()->id, ['approve' => true])->assertSessionHas('message', 'Request di-approve.');
        $this->as('fikri')->post("/proyek/{$project->id}/selesai", $done)->assertSessionHasNoErrors();
        $this->as('anwar')->post('/persetujuan/'.$project->approvals()->latest('id')->first()->id, ['approve' => true])->assertSessionHas('message', 'Request di-approve.');
        $this->assertSame(ProjectStatus::Selesai, $project->fresh()->status);
    }

    public function test_errors_are_shown_in_the_app(): void
    {
        $this->as('irfan')->get('/proyek/999999')->assertNotFound()
            ->assertInertia(fn (Page $page) => $page->component('error')->where('status', 404));
        $this->get('/tidak-ada')->assertNotFound()->assertInertia(fn (Page $page) => $page->component('error'));
    }

    public function test_only_the_head_resets_and_stays_logged_in(): void
    {
        $count = Project::count();
        Project::query()->update(['status' => ProjectStatus::Selesai]);
        foreach (['rahmat', 'syamsul'] as $name) {
            $this->as($name)->post('/demo/reset')->assertForbidden();
        }
        $this->as('anwar')->post('/demo/reset')->assertRedirect('/');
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
        $id = Project::where('name', 'Sistem Gudang Terpadu')->value('id');
        $task = Project::find($id)->tasks()->value('id');
        $meeting = Project::find($id)->events()->whereNotNull('minutes_at')->value('id');
        $document = Project::find($id)->documents()->whereNotNull('path')->value('id');
        foreach (['anwar', 'rahmat', 'irfan', 'syamsul'] as $name) {
            foreach (['/', '/proyek', "/proyek/$id", "/proyek/$id/tim", "/proyek/$id/riwayat", "/proyek/$id/timeline", "/proyek/$id/anggaran", "/proyek/$id/risiko", "/proyek/$id/laporan", "/proyek/$id/meeting/$meeting", "/tugas/$task", "/tugas/proyek/$id", '/tugas', '/kalender', '/persetujuan', '/notifikasi', '/laporan', '/cari?q=gudang', '/proyek/ekspor', "/proyek/$id/ekspor", "/proyek/$id/dokumen/$document"] as $url) {
                $this->as($name)->get($url)->assertOk();
            }
        }
    }
}
