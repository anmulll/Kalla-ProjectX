<?php

namespace Tests\Feature;

use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Document;
use App\Models\Notice;
use App\Models\Project;
use App\Models\Task;
use App\Models\TaskFile;
use App\Models\User;
use App\Support\DemoData;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

class TaskDetailTest extends TestCase
{
    private Project $project;

    private Task $task;

    private string $url;

    protected function setUp(): void
    {
        parent::setUp();
        $this->project = $this->project();
        $this->task = $this->task($this->project);
        $this->url = "/tugas/{$this->task->id}";
    }

    public function test_the_side_panel_gets_the_task_as_json(): void
    {
        $this->actingAs($this->project->manager)->getJson($this->url)->assertOk()
            ->assertJsonPath('task.title', $this->task->title)
            ->assertJsonStructure(['items', 'logs', 'files', 'canEditItems', 'canManage', 'project' => ['name', 'team']]);
        $this->actingAs($this->user(Role::Anggota))->getJson($this->url)->assertForbidden();
    }

    private function upload(User $by, ?UploadedFile $file = null): TaskFile
    {
        $this->actingAs($by)->post("$this->url/bukti", ['files' => [$file ?? UploadedFile::fake()->image('Foto.jpg')]])->assertSessionHasNoErrors();

        return $this->task->files()->latest('id')->first();
    }

    /** Berkas tiruan Laravel melaporkan jenis dari namanya. Yang ini diperiksa dari isinya, seperti unggahan sungguhan. */
    private function realFile(string $name, string $content): UploadedFile
    {
        file_put_contents($path = tempnam(sys_get_temp_dir(), 'bukti'), $content);

        return new UploadedFile($path, $name, null, null, true);
    }

    /** Memastikan hanya nama yang disebut yang tidak ditolak. */
    private function assertOnly(array $allowed, callable $request): void
    {
        $people = [
            'kepala' => $this->user(Role::KepalaIct),
            'pengguna' => $this->user(Role::Pengguna),
            'pengguna lain' => $this->user(Role::Pengguna, $this->unit('Kalla Aspal')),
            'manajer' => $this->project->manager,
            'penanggung jawab' => $this->task->assignee,
            'anggota tim' => $this->task($this->project)->assignee,
            'orang luar' => $this->user(Role::Anggota, $this->project->unit),
        ];
        foreach ($people as $name => $person) {
            $status = $request($this->actingAs($person))->getStatusCode();
            $this->assertSame(in_array($name, $allowed), $status !== 403, "$name mendapat $status");
        }
    }

    public function test_who_does_what(): void
    {
        $viewers = ['kepala', 'pengguna', 'manajer', 'penanggung jawab', 'anggota tim'];
        $workers = ['manajer', 'penanggung jawab'];
        $file = $this->upload($this->task->assignee);

        $this->assertOnly($viewers, fn ($as) => $as->get($this->url));
        $this->assertOnly($viewers, fn ($as) => $as->get("$this->url/bukti/{$file->id}"));
        $this->assertOnly(array_values(array_diff($viewers, ['pengguna'])), fn ($as) => $as->post("$this->url/catatan", ['body' => 'Halo']));
        $this->assertOnly($workers, fn ($as) => $as->post("$this->url/bukti"));
        $this->assertOnly($workers, fn ($as) => $as->post("$this->url/dokumen"));
        auth()->logout();
        $this->get("$this->url/bukti/{$file->id}")->assertRedirect('/masuk');
    }

    public function test_evidence_is_stored_privately_and_served_safely(): void
    {
        $image = $this->upload($this->task->assignee, UploadedFile::fake()->image('Foto 50% "rangka".jpg'));
        Storage::assertExists($image->path);
        $this->assertStringStartsWith("bukti/{$this->task->id}/", $image->path);
        $this->get("$this->url/bukti/{$image->id}")->assertOk()->assertHeader('Content-Type', 'image/jpeg')->assertHeader('X-Content-Type-Options', 'nosniff');
        // Thumbnail boleh disimpan browser asalkan selalu ditanyakan dulu: tidak diunduh ulang, dan hak aksesnya tetap diperiksa.
        $photo = $this->get("$this->url/bukti/{$image->id}", ['Sec-Fetch-Dest' => 'image']);
        $this->assertStringContainsString('no-cache', $photo->headers->get('Cache-Control'));
        $this->assertStringNotContainsString('no-store', $photo->headers->get('Cache-Control'));
        $kept = ['If-None-Match' => (string) $photo->headers->get('ETag'), 'Sec-Fetch-Dest' => 'image'];
        $this->get("$this->url/bukti/{$image->id}", $kept)->assertStatus(304);
        // Dibuka sebagai halaman: tidak disimpan, karena tombol Back menampilkan simpanan tanpa bertanya ke server.
        foreach (['document', null] as $as) {
            $opened = $this->get("$this->url/bukti/{$image->id}", array_filter(['If-None-Match' => $kept['If-None-Match'], 'Sec-Fetch-Dest' => $as]))->assertOk();
            $this->assertStringContainsString('no-store', $opened->headers->get('Cache-Control'));
        }
        $sheet = $this->upload($this->task->assignee, UploadedFile::fake()->create('Data.xlsx', 5, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'));
        $this->assertStringStartsWith('inline', $this->get("$this->url/bukti/{$image->id}")->headers->get('Content-Disposition'));
        $this->assertStringStartsWith('attachment', $this->get("$this->url/bukti/{$sheet->id}")->headers->get('Content-Disposition'));
        $this->assertStringContainsString('no-store', $this->get("$this->url/bukti/{$sheet->id}")->headers->get('Cache-Control'));
        $this->actingAs($this->user(Role::Anggota))->get("$this->url/bukti/{$image->id}", $kept)->assertForbidden();
        $this->actingAs($this->task->assignee);
        $this->delete("$this->url/bukti/{$sheet->id}");

        $this->get($this->url)->assertInertia(fn (Page $page) => $page->component('task')
            ->where('files.0.name', 'Foto 50% "rangka".jpg')->where('files.0.canDelete', true)->missing('files.0.path')
            ->where('logs.2.type', 'bukti')->where('logs.2.user', $this->task->assignee->name));

        // Alamat tugas lain tidak membuka bukti ini.
        $other = $this->task($this->project, ['assignee_id' => $this->task->assignee_id]);
        $this->get("/tugas/{$other->id}/bukti/{$image->id}")->assertNotFound();
    }

    public function test_only_safe_file_types_and_sizes_are_accepted(): void
    {
        $this->actingAs($this->task->assignee);
        $bad = [
            UploadedFile::fake()->createWithContent('halaman.html', '<script>alert(1)</script>'),
            UploadedFile::fake()->createWithContent('gambar.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>'),
            $this->realFile('menyamar.jpg', '<?php echo 1;'),
            $this->realFile('menyamar.pdf', '<html><script>alert(1)</script></html>'),
            UploadedFile::fake()->image('foto.php'),
            UploadedFile::fake()->create('besar.pdf', 10241, 'application/pdf'),
        ];
        foreach ($bad as $file) {
            $this->post("$this->url/bukti", ['files' => [$file]])->assertSessionHasErrors('files.0');
        }
        $this->post("$this->url/bukti", ['files' => []])->assertSessionHasErrors('files');
        $this->post("$this->url/bukti", ['files' => array_fill(0, 6, UploadedFile::fake()->image('a.png'))])->assertSessionHasErrors('files');
        $this->assertSame(0, TaskFile::count());
        $this->assertSame([], Storage::allFiles());
    }

    public function test_who_deletes_evidence(): void
    {
        $mine = $this->upload($this->task->assignee);
        $managers = $this->upload($this->project->manager);

        $this->actingAs($this->task->assignee)->delete("$this->url/bukti/{$managers->id}")->assertForbidden();
        $this->delete("$this->url/bukti/{$mine->id}")->assertSessionHasNoErrors();
        Storage::assertMissing($mine->path);
        $this->assertSame('hapus', $this->task->logs()->latest('id')->first()->type);
        $this->actingAs($this->project->manager)->delete("$this->url/bukti/{$managers->id}")->assertSessionHasNoErrors();
        $this->assertSame(0, TaskFile::count());
    }

    public function test_deleting_a_task_removes_its_evidence(): void
    {
        $file = $this->upload($this->task->assignee);
        // Bukti di proyek yang berjalan tidak bisa hilang bersama tugasnya.
        $this->actingAs($this->project->manager)->delete($this->url)->assertSessionHasErrors('task');
        Storage::assertExists($file->path);
        $this->project->update(['status' => ProjectStatus::Persiapan]);
        $this->delete($this->url)->assertRedirect("/tugas/proyek/{$this->project->id}");
        Storage::assertMissing($file->path);
        $this->assertModelMissing($file);
    }

    public function test_history_records_real_changes_only(): void
    {
        $this->actingAs($this->task->assignee);
        $this->patch("$this->url/status", ['status' => 'berjalan']); // sudah berjalan
        $this->assertSame(0, $this->task->logs()->count());
        $this->patch("$this->url/status", ['status' => 'terhambat', 'blocked_reason' => 'Izin']);
        $this->post("$this->url/catatan", ['body' => 'Sudah dihubungi']);
        $this->post("$this->url/catatan", ['body' => ''])->assertSessionHasErrors('body');

        $next = $this->user(Role::Anggota, $this->project->unit);
        $this->project->members()->attach($next);
        $form = ['phase' => 'Persiapan', 'title' => 'Survei', 'description' => 'Ukur lahan', 'assignee_id' => $this->task->assignee_id, 'start_date' => '2026-12-10', 'due_date' => '2027-01-10'];
        $this->actingAs($this->project->manager)->put($this->url, $form)->assertSessionHasNoErrors();
        $this->put($this->url, ['assignee_id' => $next->id, 'due_date' => '2027-01-12'] + $form)->assertSessionHasNoErrors();

        $this->get($this->url)->assertInertia(fn (Page $page) => $page->where('task.description', 'Ukur lahan')
            ->where('logs', fn ($logs) => $logs->pluck('type')->all() === ['ubah', 'catatan', 'status'])
            ->where('logs.0.body', "PIC {$this->task->assignee->name} menjadi {$next->name}\nDeadline 10 Jan 2027 menjadi 12 Jan 2027")
            ->where('logs.2.status', 'terhambat')->where('logs.2.body', 'Izin'));
    }

    public function test_an_approved_schedule_change_is_in_the_history(): void
    {
        $approval = $this->approval($this->project, ApprovalType::Jadwal, '2027-02-05');
        $this->actingAs($this->user(Role::KepalaIct, $this->project->unit))->post("/persetujuan/{$approval->id}", ['approve' => true])->assertSessionHasNoErrors();
        $this->assertStringContainsString('mundur 5 hari menjadi 15 Jan 2027', $this->task->logs()->sole()->body);
    }

    public function test_documents_are_shared_with_the_project(): void
    {
        $doc = ['kind' => 'Laporan', 'url' => 'https://contoh.test/a', 'added_by' => $this->project->manager_id];
        $existing = $this->project->documents()->create(['name' => 'KAK'] + $doc);
        $foreign = $this->project(['name' => 'Lain'])->documents()->create(['name' => 'Rahasia'] + $doc);
        $this->actingAs($this->task->assignee);

        $this->get($this->url)->assertInertia(fn (Page $page) => $page->where('available', fn ($list) => $list->pluck('name')->all() === ['KAK'])->has('documents', 0));
        $this->post("$this->url/dokumen", ['document_id' => $foreign->id])->assertSessionHasErrors('document_id');
        $this->post("$this->url/dokumen", ['document_id' => $existing->id])->assertSessionHasNoErrors();
        $this->post("$this->url/dokumen", ['name' => 'X', 'kind' => 'Laporan', 'url' => 'javascript:alert(1)'])->assertSessionHasErrors('url');
        $this->post("$this->url/dokumen", ['name' => 'Baru', 'kind' => 'Laporan', 'url' => 'https://contoh.test/b'])->assertSessionHasNoErrors();
        $this->assertEqualsCanonicalizing(['KAK', 'Baru'], $this->task->documents()->pluck('name')->all());
        $this->assertSame(2, $this->project->documents()->count());

        // Melepas dari tugas tidak menghapus dokumen proyek.
        $this->delete("$this->url/dokumen/{$existing->id}")->assertSessionHasNoErrors();
        $this->assertModelExists($existing);
        $this->delete("$this->url/dokumen/{$foreign->id}")->assertNotFound();
    }

    public function test_a_finished_project_only_accepts_notes(): void
    {
        $file = $this->upload($this->task->assignee);
        $this->project->update(['status' => ProjectStatus::Selesai]);
        $this->actingAs($this->project->manager);
        $this->post("$this->url/bukti")->assertForbidden();
        $this->post("$this->url/dokumen")->assertForbidden();
        $this->delete("$this->url/bukti/{$file->id}")->assertForbidden();
        $this->post("$this->url/catatan", ['body' => 'Terima kasih'])->assertSessionHasNoErrors();
        $this->get($this->url)->assertInertia(fn (Page $page) => $page->where('task.canUpdate', false)->where('files.0.canDelete', false)->where('canManage', false));
    }

    public function test_sample_tasks_have_a_history_that_matches_their_status(): void
    {
        $this->project->delete();
        DemoData::seed();
        $old = Storage::allFiles();
        $this->assertNotEmpty($old);
        DemoData::reset();
        $this->assertSame([], array_values(array_filter($old, Storage::exists(...))));
        $this->assertCount(TaskFile::count() + Document::whereNotNull('path')->count(), Storage::allFiles());

        foreach (Task::with(['logs' => fn ($q) => $q->orderBy('created_at')->orderBy('id'), 'files'])->get() as $task) {
            $this->assertSame($task->status->value, $task->logs->where('type', 'status')->last()?->status->value ?? 'belum', $task->title);
            $this->assertTrue($task->logs->every(fn ($l) => $l->created_at->lte(now())), $task->title);
        }
        $this->assertStringStartsWith('%PDF-', Storage::get(TaskFile::first()->path));
    }

    public function test_finishing_a_task_clears_its_reminder(): void
    {
        $this->task->update(['due_date' => '2026-12-20']);
        $this->actingAs($this->task->assignee)->get('/');
        $reminder = Notice::where('kind', 'tenggat')->sole();
        $this->patch("{$this->task->url()}/status", ['status' => 'terhambat', 'blocked_reason' => 'Hujan']);
        $this->assertNull($reminder->fresh()->read_at);
        $this->patch("{$this->task->url()}/status", ['status' => 'selesai'])->assertSessionHasNoErrors();
        $this->assertNotNull($reminder->fresh()->read_at);
    }

    public function test_old_project_addresses_lead_to_the_task_pages(): void
    {
        $this->actingAs($this->project->manager)->get("/proyek/{$this->project->id}/tugas")->assertRedirect("/tugas/proyek/{$this->project->id}");
        $this->get("/proyek/{$this->project->id}/tugas/{$this->task->id}")->assertRedirect($this->url);
    }

    public function test_an_unstarted_task_is_flagged_and_finishing_without_proof_offers_it(): void
    {
        $this->task->update(['status' => TaskStatus::Belum]);
        $this->actingAs($this->task->assignee)->get($this->url)->assertInertia(fn (Page $page) => $page->where('task.startOverdue', 13));

        $this->patch("$this->url/status", ['status' => 'selesai'])->assertSessionHas('proof', $this->url);
        $this->get($this->url)->assertInertia(fn (Page $page) => $page->where('task.startOverdue', null));
    }

    public function test_evidence_of_a_finished_task_is_kept_until_it_is_reopened(): void
    {
        $file = $this->upload($this->task->assignee);
        $this->task->update(['status' => TaskStatus::Selesai]);
        foreach ([$this->task->assignee, $this->project->manager] as $user) {
            $this->actingAs($user)->delete("$this->url/bukti/{$file->id}")->assertForbidden();
        }
        Storage::assertExists($file->path);

        $this->task->update(['status' => TaskStatus::Berjalan]);
        $this->actingAs($this->task->assignee)->delete("$this->url/bukti/{$file->id}")->assertSessionHasNoErrors();
        Storage::assertMissing($file->path);
    }
}
