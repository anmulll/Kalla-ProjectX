<?php

namespace Tests\Feature;

use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Models\Approval;
use App\Models\Notice;
use App\Models\Project;
use Illuminate\Http\UploadedFile;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

class DraftTest extends TestCase
{
    private function prd(): UploadedFile
    {
        return new UploadedFile(base_path('docs/demo/PRD Portal Antrean Bengkel.docx'), 'PRD.docx', null, null, true);
    }

    public function test_a_draft_is_filled_from_the_prd_divided_and_then_approved(): void
    {
        $manager = $this->user(Role::Manajer, $this->unit());
        $developer = $this->user(Role::Anggota, $this->unit());
        $tester = $this->user(Role::Anggota, $this->unit());
        $this->actingAs($manager)->post('/proyek', ['name' => 'Bengkel', 'unit_id' => 0])->assertSessionHasNoErrors();
        $project = Project::sole();
        $url = "/proyek/$project->id";
        $this->post("$url/tim", ['user_id' => $developer->id, 'duty' => 'Pengembang'])->assertSessionHasNoErrors();
        $this->post("$url/tim", ['user_id' => $tester->id, 'duty' => 'Penguji'])->assertSessionHasNoErrors();

        $this->post("$url/draf/kirim", ['reason' => 'Perlu'])->assertSessionHasErrors('reason');
        $this->post("$url/draf/prd", ['file' => $this->prd()])->assertSessionHasNoErrors();

        $project->refresh();
        $this->assertSame(['Portal Antrean Bengkel', '2027-01-04', '2027-03-31', 450_000_000, []], [$project->name, $project->start_date->toDateString(), $project->end_date->toDateString(), $project->budget, $project->draft_missing]);
        $this->assertSame(8, $project->tasks()->count());
        $this->assertSame($developer->id, $project->tasks()->where('title', 'Bangun layar antrean bengkel')->value('assignee_id'));
        $this->assertSame($tester->id, $project->tasks()->where('title', 'Uji fungsi dan beban')->value('assignee_id'));
        $this->get($url)->assertInertia(fn (Page $page) => $page->component('project-draft')->has('tasks', 8));

        // Membaca ulang mengganti tugasnya, tidak menggandakan.
        $this->post("$url/draf/prd", ['file' => $this->prd()])->assertSessionHasNoErrors();
        $this->assertSame(8, $project->tasks()->count());

        $this->post("$url/draf/kirim", ['reason' => 'Perlu'])->assertSessionHasNoErrors();
        $this->assertSame(ProjectStatus::Diajukan, $project->refresh()->status);
        $this->post("$url/draf/prd", ['file' => $this->prd()])->assertForbidden();

        $head = $this->user(Role::KepalaIct);
        $this->actingAs($head)->post('/persetujuan/'.Approval::sole()->id, ['approve' => false, 'note' => 'Perjelas'])->assertSessionHasNoErrors();
        // Dikembalikan: halaman drafnya terbuka lagi, lalu bisa diajukan ulang.
        $this->actingAs($manager)->get($url)->assertInertia(fn (Page $page) => $page->component('project-draft')->where('returned.note', 'Perjelas'));
        $this->post("$url/draf/kirim", ['reason' => 'Sudah diperjelas'])->assertSessionHasNoErrors();
        $this->actingAs($head)->post('/persetujuan/'.Approval::latest('id')->first()->id, ['approve' => true])->assertSessionHasNoErrors();

        $this->assertSame([ProjectStatus::Persiapan, 8], [$project->refresh()->status, $project->tasks()->count()]);
        $this->assertTrue(Notice::where('user_id', $developer->id)->where('title', 'like', 'Anda mendapat % tugas di %')->exists());
    }
}
