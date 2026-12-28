<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\Document;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class DocumentTest extends TestCase
{
    private function pdf(string $name = 'kontrak.pdf'): UploadedFile
    {
        return UploadedFile::fake()->createWithContent($name, "%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF");
    }

    public function test_an_uploaded_document_is_only_open_to_viewers(): void
    {
        $project = $this->project();
        $url = "/proyek/$project->id/dokumen";
        $this->actingAs($project->manager)->post($url, ['name' => 'Kontrak utama', 'kind' => 'Kontrak', 'file' => $this->pdf()])->assertSessionHasNoErrors();
        $document = Document::sole();
        Storage::assertExists($document->path);
        $this->assertNull($document->url);
        $response = $this->get("$url/$document->id")->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->assertStringContainsString('inline', $response->headers->get('Content-Disposition'));
        $this->assertStringContainsString('Kontrak utama.pdf', $response->headers->get('Content-Disposition'));

        $this->actingAs($this->user(Role::Pengguna))->get("$url/$document->id")->assertOk();
        $this->delete("$url/$document->id")->assertForbidden();
        $this->actingAs($this->user(Role::Pengguna, $this->unit('Kalla Toyota')))->get("$url/$document->id")->assertForbidden();
        // Nomor dokumen proyek lain tidak bisa dibuka lewat proyek sendiri.
        $other = $this->project(['name' => 'Lain']);
        $this->actingAs($other->manager)->get("/proyek/$other->id/dokumen/$document->id")->assertNotFound();

        $this->actingAs($project->manager)->delete("$url/$document->id")->assertSessionHasNoErrors();
        Storage::assertMissing($document->path);
    }

    public function test_links_still_work_and_bad_files_are_refused(): void
    {
        $project = $this->project();
        $url = "/proyek/$project->id/dokumen";
        $this->actingAs($project->manager)->post($url, ['name' => 'Gambar', 'kind' => 'Gambar', 'url' => 'https://example.com/a'])->assertSessionHasNoErrors();
        $this->get("$url/".Document::sole()->id)->assertNotFound();

        $this->post($url, ['name' => 'Kosong', 'kind' => 'Gambar'])->assertSessionHasErrors(['url' => 'Pilih berkas atau isi tautannya.']);
        $this->post($url, ['name' => 'Skrip', 'kind' => 'Gambar', 'url' => 'javascript:alert(1)'])->assertSessionHasErrors('url');
        // Berkas tiruan Laravel melaporkan jenis dari namanya, jadi yang ini berkas sungguhan.
        $path = tempnam(sys_get_temp_dir(), 'px');
        file_put_contents($path, '<html><script>alert(1)</script></html>');
        $this->post($url, ['name' => 'Samaran', 'kind' => 'Gambar', 'file' => new UploadedFile($path, 'foto.png', null, null, true)])->assertSessionHasErrors('file');
        unlink($path);
        $this->post($url, ['name' => 'Besar', 'kind' => 'Gambar', 'file' => UploadedFile::fake()->create('a.pdf', 26 * 1024, 'application/pdf')])->assertSessionHasErrors(['file' => 'Ukuran berkas paling besar 25 MB.']);
        $this->assertSame(1, Document::count());
        $this->assertSame([], Storage::allFiles('dokumen'));
    }

    public function test_a_task_can_get_an_uploaded_document(): void
    {
        $task = $this->task($this->project());
        $this->actingAs($task->assignee)->post("/proyek/$task->project_id/tugas/$task->id/dokumen", ['name' => 'Berita acara', 'kind' => 'Laporan', 'file' => $this->pdf()])->assertSessionHasNoErrors();
        $this->assertSame('Berita acara', $task->documents()->sole()->name);
        Storage::assertExists($task->documents()->sole()->path);
    }
}
