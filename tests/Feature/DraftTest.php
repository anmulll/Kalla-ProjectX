<?php

namespace Tests\Feature;

use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Approval;
use App\Models\Notice;
use App\Models\Project;
use App\Support\Prd;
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
        $this->assertSame(['Bengkel', '2027-01-04', '2027-03-31', 450_000_000, []], [$project->name, $project->start_date->toDateString(), $project->end_date->toDateString(), $project->budget, $project->draft_missing]);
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

    private function draft(): Project
    {
        return $this->project(['status' => ProjectStatus::Draf, 'start_date' => '2026-12-23', 'end_date' => '2027-03-23', 'budget' => 0, 'draft_missing' => ['budget']]);
    }

    private const DETAILS = ['name' => 'Gudang', 'unit_id' => 0, 'start_date' => '2026-12-23', 'end_date' => '2027-03-23', 'budget' => 5_000_000];

    public function test_a_prd_that_cannot_be_read_still_leads_to_a_proposal(): void
    {
        $project = $this->draft();
        $url = "/proyek/$project->id";
        $path = tempnam(sys_get_temp_dir(), 'prd');
        Prd::write($path, ['Dokumen bebas tanpa tabel.']);
        $member = $this->user(Role::Anggota);
        $project->members()->attach($member);

        $this->actingAs($project->manager)->post("$url/draf/prd", ['file' => new UploadedFile($path, 'PRD.docx', null, null, true)])->assertSessionHasNoErrors();
        $this->assertSame([1, 0], [$project->documents()->count(), $project->tasks()->count()]);

        $form = ['phase' => 'Awal', 'title' => 'Ukur', 'assignee_id' => $member->id, 'start_date' => '2026-12-24', 'due_date' => '2026-12-30'];
        $this->post($project->tasksUrl(), $form)->assertSessionHasNoErrors();
        $task = $project->tasks()->sole();
        $this->put($task->url(), ['due_date' => '2027-01-20'] + $form)->assertSessionHasNoErrors();
        $this->assertSame('2027-01-20', $task->fresh()->planned_due_date->toDateString(), 'rencana draf belum dikunci');
        $this->assertSame(0, Notice::where('user_id', $member->id)->count(), 'belum dikabari sebelum disetujui');
        $this->get("$url/timeline")->assertOk();

        // Isian yang belum disimpan ikut terkirim.
        $this->post("$url/draf/kirim", ['reason' => 'Perlu'] + self::DETAILS)->assertSessionHasNoErrors();
        $this->assertSame([ProjectStatus::Diajukan, 5_000_000], [$project->refresh()->status, $project->budget]);
        $this->post("$url/draf/kirim", ['reason' => 'Perlu'])->assertForbidden();
        $this->actingAs($this->user(Role::KepalaIct))->get('/persetujuan')->assertInertia(fn (Page $page) => $page->where('approvals.0.proposal.people', 2)->has('approvals.0.proposal.documents', 1));
    }

    public function test_a_prd_with_a_details_table_and_merged_phases_is_read(): void
    {
        $path = tempnam(sys_get_temp_dir(), 'prd');
        Prd::write($path, [
            [['Nama proyek', 'Portal'], ['Tanggal mulai:', '4 Januari 2027'], ['Anggaran', 'Rp 5.000.000']],
            [Prd::COLUMNS, ['Analisis', 'Wawancara', '', 'Analis', '5'], ['', 'Observasi', '', '', '3'], ['Uji', 'Uji fungsi', '', '', '2']],
        ]);
        $found = Prd::read($path);
        $this->assertSame(['Portal', '2027-01-04', 5_000_000], [$found['name'], $found['start_date'], $found['budget']]);
        $this->assertSame(['Analisis', 'Analisis', 'Uji'], array_column($found['tasks'], 'phase'));
    }

    public function test_tasks_follow_the_draft_schedule_or_stop_the_proposal(): void
    {
        $project = $this->draft();
        $url = "/proyek/$project->id";
        $project->documents()->create(['added_by' => $project->manager_id, 'name' => 'PRD', 'kind' => 'PRD', 'url' => 'https://example.com/a']);
        $task = $this->task($project, ['start_date' => '2026-12-24', 'due_date' => '2027-01-20', 'status' => TaskStatus::Belum]);

        $this->actingAs($project->manager)->put("$url/draf", ['start_date' => '2027-06-23', 'end_date' => '2027-09-30'] + self::DETAILS)->assertSessionHasNoErrors();
        $task->refresh();
        $this->assertSame(['2027-06-24', '2027-07-21', '2027-07-21'], [$task->start_date->toDateString(), $task->due_date->toDateString(), $task->planned_due_date->toDateString()]);

        $this->post("$url/draf/kirim", ['reason' => 'Perlu', 'start_date' => '2027-06-23', 'end_date' => '2027-07-01'] + self::DETAILS)->assertSessionHasErrors('reason');
        $this->assertSame([ProjectStatus::Draf, '2027-09-30'], [$project->refresh()->status, $project->end_date->toDateString()]);
    }

    public function test_only_a_draft_that_was_never_sent_can_be_deleted(): void
    {
        $project = $this->draft();
        $this->task($project);
        $this->actingAs($this->user(Role::Manajer))->delete("/proyek/$project->id/draf")->assertForbidden();
        $project->update(['status' => ProjectStatus::Ditolak]);
        $this->actingAs($project->manager)->delete("/proyek/$project->id/draf")->assertForbidden();
        $project->update(['status' => ProjectStatus::Draf]);
        $this->delete("/proyek/$project->id/draf")->assertRedirect('/proyek');
        $this->assertModelMissing($project);
    }
}
