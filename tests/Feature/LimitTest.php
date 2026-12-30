<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Task;
use App\Support\Workload;
use Illuminate\Http\UploadedFile;
use Tests\TestCase;

/** Satu akun tidak boleh memenuhi penyimpanan atau membanjiri notifikasi orang lain. */
class LimitTest extends TestCase
{
    public function test_notes_uploads_and_feedback_are_rate_limited_per_account(): void
    {
        $project = $this->project();
        $task = $this->task($project);
        $this->actingAs($task->assignee);
        for ($i = 0; $i < 20; $i++) {
            $this->post("/tugas/$task->id/catatan", ['body' => "Catatan $i"])->assertSessionHasNoErrors();
        }
        $this->post("/tugas/$task->id/catatan", ['body' => 'Lagi'])->assertSessionHasErrors('body');
        // Jatahnya satu untuk semua kiriman.
        $this->post("/tugas/$task->id/bukti", ['files' => [UploadedFile::fake()->image('a.jpg')]])->assertSessionHasErrors('files');
        $this->post("/proyek/$project->id/feedback", ['body' => 'Halo'])->assertSessionHasErrors('body');
        $this->post("/proyek/$project->id/dokumen", ['name' => 'A', 'kind' => 'Lainnya', 'url' => 'https://contoh.id'])->assertSessionHasErrors('url');
        // Melampirkan dokumen yang sudah ada: pesannya harus sampai ke pilihan yang dipakai.
        $document = $project->documents()->create(['added_by' => $project->manager_id, 'name' => 'A', 'kind' => 'Lainnya', 'url' => 'https://contoh.id']);
        $this->post("/tugas/$task->id/dokumen", ['document_id' => $document->id])->assertSessionHasErrors('document_id');
        $this->assertSame(20, $task->logs()->where('type', 'catatan')->count());

        $this->travel(61)->seconds();
        $this->post("/tugas/$task->id/catatan", ['body' => 'Lagi'])->assertSessionHasNoErrors();
    }

    public function test_a_task_holds_a_limited_number_of_evidence_files(): void
    {
        $task = $this->task($this->project());
        for ($i = 0; $i < 49; $i++) {
            $task->files()->create(['user_id' => $task->assignee_id, 'name' => "f$i", 'path' => "bukti/$i", 'mime' => 'image/png', 'size' => 1]);
        }
        $upload = fn (int $count) => $this->actingAs($task->assignee)->post("/tugas/$task->id/bukti", ['files' => array_map(fn (int $i) => UploadedFile::fake()->image("$i.jpg"), range(1, $count))]);

        $upload(2)->assertSessionHasErrors('files');
        $upload(1)->assertSessionHasNoErrors();
        $this->assertSame(50, $task->files()->count());
    }

    public function test_a_project_holds_a_limited_number_of_documents(): void
    {
        $project = $this->project();
        for ($i = 0; $i < 200; $i++) {
            $project->documents()->create(['added_by' => $project->manager_id, 'name' => "d$i", 'kind' => 'Lainnya', 'url' => 'https://contoh.id']);
        }

        $this->actingAs($project->manager)->post("/proyek/$project->id/dokumen", ['name' => 'Satu lagi', 'kind' => 'Lainnya', 'url' => 'https://contoh.id'])
            ->assertSessionHasErrors(['url' => 'Satu project maksimal 200 dokumen. Hapus yang tidak dipakai dulu.']);
    }

    public function test_unanswered_feedback_is_limited_per_person(): void
    {
        $project = $this->project();
        $user = $this->user(Role::Pengguna);
        $send = function () use ($project, $user) {
            $this->travel(5)->seconds();

            return $this->actingAs($user)->post("/proyek/$project->id/feedback", ['body' => 'Masukan']);
        };
        for ($i = 0; $i < 10; $i++) {
            $send()->assertSessionHasNoErrors();
        }
        $send()->assertSessionHasErrors('body');

        $project->feedback()->first()->update(['handled_at' => now(), 'handled_by' => $project->manager_id, 'reply' => 'Oke']);
        $send()->assertSessionHasNoErrors();

        // Pesan Project Manager sendiri tidak pernah "dibalas", jadi tidak ikut dibatasi.
        for ($i = 0; $i < 11; $i++) {
            $this->travel(5)->seconds();
            $this->actingAs($project->manager)->post("/proyek/$project->id/feedback", ['body' => 'Balasan'])->assertSessionHasNoErrors();
        }
    }

    public function test_hours_are_divided_over_the_workdays_of_any_task_length(): void
    {
        for ($start = today(); $start->lt('2027-01-12'); $start->addDay()) {
            foreach ([0, 1, 4, 6, 7, 8, 13, 30, 95] as $length) {
                $task = new Task(['start_date' => $start->toDateString(), 'due_date' => $start->copy()->addDays($length)->toDateString(), 'hours' => 40, 'status' => TaskStatus::Berjalan]);
                // Dihitung satu per satu, sebagai pembanding.
                for ($from = $start->copy(); ! Workload::isWorkday($from); $from->addDay());
                $workdays = 0;
                for ($day = $from->copy(); $day->lte($task->due_date->max($from)); $day->addDay()) {
                    $workdays += (int) Workload::isWorkday($day);
                }
                $this->assertEqualsWithDelta(40 / $workdays, array_values(Workload::spread($task, collect([$from->toDateString()])))[0], 1e-9, $start->toDateString()." + $length");
            }
        }
    }

    public function test_very_long_tasks_do_not_slow_the_workload(): void
    {
        $task = new Task(['start_date' => '2000-01-03', 'due_date' => '2099-12-31', 'hours' => 40, 'status' => TaskStatus::Berjalan]);
        $started = microtime(true);
        for ($i = 0; $i < 500; $i++) {
            Workload::spread($task, collect(['2026-12-23']));
        }

        $this->assertLessThan(2.0, microtime(true) - $started);
    }

    public function test_a_task_waits_on_a_limited_number_of_tasks(): void
    {
        $project = $this->project();

        $this->actingAs($project->manager)->post("/tugas/proyek/$project->id", ['depends_on' => range(1, 101)])
            ->assertSessionHasErrors(['depends_on' => 'Satu task maksimal menunggu 100 task lain.']);
    }
}
