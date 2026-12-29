<?php

namespace Tests\Feature;

use App\Enums\ProjectStatus;
use App\Enums\TaskStatus;
use App\Models\Notice;
use App\Models\Task;
use App\Support\Curve;
use Illuminate\Support\Facades\Cache;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** Bobot tugas menurut lamanya, dan kabar berkala dari tugas yang sedang dikerjakan. */
class WorkloadTest extends TestCase
{
    public function test_long_tasks_weigh_more_in_the_work_progress(): void
    {
        $project = $this->project();
        $this->task($project, ['start_date' => '2026-12-01', 'due_date' => '2026-12-05', 'status' => TaskStatus::Selesai, 'checked_at' => now()]); // 5 hari
        $this->task($project, ['start_date' => '2026-12-06', 'due_date' => '2026-12-20', 'status' => TaskStatus::Berjalan]); // 15 hari
        $this->task($project, ['start_date' => '2027-01-01', 'due_date' => '2027-01-30', 'status' => TaskStatus::Belum]); // 30 hari

        $this->assertSame([5, 15, 30], Task::orderBy('id')->pluck('weight')->all());
        $this->actingAs($project->manager)->get("/proyek/$project->id")->assertInertia(fn (Page $page) => $page
            ->where('project.progress', 33) // satu dari tiga tugas
            ->where('project.work', ['done' => 10, 'plan' => 40]));

        // Kurva-S memakai bobot yang sama.
        $today = collect(Curve::of($this->fresh($project)))->firstWhere('date', '2026-12-23');
        $this->assertSame([10, 40], [$today['done'], $today['plan']]);
    }

    public function test_the_weight_is_locked_with_the_plan(): void
    {
        $project = $this->project(['status' => ProjectStatus::Persiapan]);
        $task = $this->task($project, ['status' => TaskStatus::Belum, 'start_date' => '2026-12-24', 'due_date' => '2026-12-28']);
        $save = fn (string $due) => $this->actingAs($project->manager)->put($task->url(), [
            'phase' => $task->phase, 'title' => $task->title, 'assignee_id' => $task->assignee_id, 'start_date' => '2026-12-24', 'due_date' => $due,
        ])->assertSessionHasNoErrors();

        $save('2027-01-02');
        $this->assertSame(10, $task->fresh()->weight);
        $project->update(['status' => ProjectStatus::Berjalan]);
        $save('2027-01-20');
        $this->assertSame(10, $task->fresh()->weight);
    }

    public function test_running_tasks_without_news_ask_for_it_every_week(): void
    {
        $this->travelTo('2026-12-07 09:00:00'); // Senin, supaya hari pemeriksaannya hari kerja.
        $project = $this->project();
        $task = $this->task($project, ['title' => 'Rangka', 'start_date' => '2026-12-02']);
        $this->task($project, ['title' => 'Atap', 'assignee_id' => $task->assignee_id, 'status' => TaskStatus::Belum]);
        $unread = function () use ($task) {
            Cache::flush();
            $this->actingAs($task->assignee)->get('/notifikasi')->assertOk();

            return Notice::where('user_id', $task->assignee_id)->whereNull('read_at')->where('title', 'like', 'Beri kabar%')->pluck('title')->all();
        };
        $quiet = fn () => $this->actingAs($project->manager)->get('/tugas')->viewData('page')['props']['people'][0]['tasks'];
        $days = fn () => collect($quiet())->firstWhere('title', 'Rangka')['quietDays'];

        $this->assertSame([], $unread());
        $this->assertNull($days());
        $this->travel(2)->days();
        $this->assertSame(['Beri kabar: Rangka'], $unread());
        $this->assertSame(['Beri kabar: Rangka'], $unread(), 'sekali seminggu');
        $this->assertSame(7, $days());

        // Mengubah rincian tugas bukan kabar kemajuan, catatan iya.
        $task->log($project->manager, 'ubah', 'Tenggat berubah');
        $this->assertSame(7, $days());
        $this->actingAs($task->assignee)->post($task->url().'/catatan', ['body' => 'Baja sudah separuh terpasang'])->assertSessionHasNoErrors();
        $this->assertNull($days());
        $this->assertSame([], $unread());

        $this->travel(7)->days();
        $this->assertSame(['Beri kabar: Rangka'], $unread());
        $this->travel(7)->days();
        $this->assertCount(1, $unread(), 'yang lama digantikan');
    }
}
