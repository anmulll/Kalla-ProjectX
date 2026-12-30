<?php

namespace Tests\Feature;

use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Approval;
use App\Models\Notice;
use App\Models\Project;
use App\Support\Prd;
use Illuminate\Database\Events\TransactionBeginning;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;
use ZipArchive;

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
        $this->assertTrue(Notice::where('user_id', $developer->id)->where('title', 'like', 'Anda mendapat % task di %')->exists());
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

    /** docx dari isi XML mentah, untuk bentuk yang tidak dibuat Prd::write. */
    private function docx(string $body): string
    {
        $path = tempnam(sys_get_temp_dir(), 'prd');
        $zip = new ZipArchive;
        $zip->open($path, ZipArchive::CREATE | ZipArchive::OVERWRITE);
        $zip->addFromString('word/document.xml', '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'.$body.'</w:body></w:document>');
        $zip->close();

        return $path;
    }

    public function test_common_ways_of_writing_a_prd_are_read(): void
    {
        $p = fn (string ...$lines) => '<w:p><w:r>'.implode('<w:br/>', array_map(fn ($line) => "<w:t>$line</w:t>", $lines)).'</w:r></w:p>';
        $row = fn (string ...$cells) => '<w:tr>'.implode('', array_map(fn ($cell) => '<w:tc>'.implode('', array_map($p, explode("\n", $cell))).'</w:tc>', $cells)).'</w:tr>';

        $found = Prd::read($this->docx(implode('', [
            $p('1. Ringkasan'),
            '<w:sdt><w:sdtContent>'.$p('Sistem antrean bengkel.').'</w:sdtContent></w:sdt>',
            $p('Tanggal Mulai : 4 Jan 2027', 'Deadline: 31/03/2027.'),
            '<w:tbl>'.$row('Budget', 'Rp 450 juta').'</w:tbl>',
            '<w:tbl>'.$row('No', 'Fase', 'Task', 'Keterangan', 'PIC', 'Durasi (hari)')
                .$row('1', 'Analisis', 'Wawancara', "Temui pengguna.\nCatat masalahnya.", 'Analis', '2 minggu')
                .$row('2', '', 'Observasi', '', '', '3-5')
                .$row('3', '', 'Rekap', '', '', '').'</w:tbl>',
        ])));

        $this->assertSame(['Sistem antrean bengkel.', '2027-01-04', '2027-03-31', 450_000_000], [$found['description'], $found['start_date'], $found['end_date'], $found['budget']]);
        $this->assertSame([14, 5, 5], array_column($found['tasks'], 'days'));
        $this->assertSame(['Analisis', 'Analisis', 'Analisis'], array_column($found['tasks'], 'phase'));
        $this->assertSame("Temui pengguna.\nCatat masalahnya.\n\nPeran: Analis", $found['tasks'][0]['description']);
        $this->assertSame(['days' => '1 task tanpa durasi yang terbaca, dipakai 5 hari.'], $found['notes']);
    }

    public function test_amounts_and_dates_are_read_only_when_they_are_clear(): void
    {
        $read = fn (string $line) => Prd::read($this->docx("<w:p><w:r><w:t>$line</w:t></w:r></w:p>"));
        foreach (['Rp 150.000.000,00' => 150_000_000, 'Rp150.000.000,-' => 150_000_000, 'IDR 150.000.000' => 150_000_000, 'Rp 150,000,000' => 150_000_000, '150000000' => 150_000_000, 'Rp 1,5 miliar' => 1_500_000_000, '750 jt' => 750_000_000, 'Rp 1,2 M' => null, 'Rp 1,500' => null, 'sekitar 100 juta' => null] as $text => $expected) {
            $this->assertSame($expected, $read("Anggaran: $text")['budget'], $text);
        }
        foreach (['12 January 2027' => '2027-01-12', '12-Des-2027' => '2027-12-12', 'Selasa, 12 Januari 2027' => '2027-01-12', '2027-01-12' => '2027-01-12', 'akhir Maret 2027' => null, '31/02/2027' => null] as $text => $expected) {
            $this->assertSame($expected, $read("Tanggal mulai: $text")['start_date'], $text);
        }
        $this->assertSame(['budget' => 'Budget "Rp 1,2 M" tidak dikenali.'], $read('Anggaran: Rp 1,2 M')['notes']);
    }

    public function test_labels_still_fill_the_draft_when_the_task_table_cannot_be_read(): void
    {
        $project = $this->draft();
        $url = "/proyek/$project->id";
        $this->task($project, ['title' => 'Tetap ada', 'start_date' => '2026-12-24', 'due_date' => '2026-12-30', 'status' => TaskStatus::Belum]);
        $path = tempnam(sys_get_temp_dir(), 'prd');
        Prd::write($path, ['Anggaran: Rp 5.000.000', 'Ringkasan: Gudang baru', 'Tanggal selesai: besok']);

        $this->actingAs($project->manager)->post("$url/draf/prd", ['file' => new UploadedFile($path, 'PRD.docx', null, null, true)])->assertSessionHasNoErrors();

        $project->refresh();
        $this->assertSame([5_000_000, 'Gudang baru', '2027-03-23', []], [$project->budget, $project->description, $project->end_date->toDateString(), $project->draft_missing]);
        $this->assertSame(['Tetap ada'], $project->tasks()->pluck('title')->all());
        $this->get($url)->assertInertia(fn (Page $page) => $page
            ->where('prdReport.read', ['Deskripsi', 'Budget'])
            ->where('prdReport.problems', ['Deadline "besok" tidak dikenali.', 'Tanggal mulai tidak ditemukan.', 'Tabel task tidak ditemukan. Butuh kolom Tugas, ditambah Tahap atau Hari.']));
    }

    public function test_the_template_shows_how_to_write_and_reads_back_cleanly(): void
    {
        $path = tempnam(sys_get_temp_dir(), 'prd');
        Prd::write($path, Prd::template());
        $found = Prd::read($path);

        $this->assertSame([null, null, null, null, null], [$found['name'], $found['description'], $found['start_date'], $found['end_date'], $found['budget']]);
        $this->assertSame([1, []], [count($found['tasks']), $found['notes']]);
        $text = json_encode(Prd::template());
        $this->assertStringNotContainsString('Nama proyek', $text);
        $this->assertStringContainsString('12 Januari 2027', $text);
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

    public function test_a_word_file_with_a_document_type_is_not_read(): void
    {
        $path = tempnam(sys_get_temp_dir(), 'prd');
        $zip = new ZipArchive;
        $zip->open($path, ZipArchive::CREATE | ZipArchive::OVERWRITE);
        // Berkas Word asli tidak pernah punya DTD; isinya bisa dipakai untuk mengembangkan teks tanpa batas.
        $zip->addFromString('word/document.xml', '<?xml version="1.0"?><!DOCTYPE w:document [<!ENTITY a "Isi dari DTD.">]><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Ringkasan: &a;</w:t></w:r></w:p></w:body></w:document>');
        $zip->close();

        $this->assertNull(Prd::read($path)['description']);
        unlink($path);
    }

    public function test_a_change_that_arrives_after_submission_is_refused(): void
    {
        $project = $this->draft();
        $member = $this->user(Role::Anggota);
        $project->members()->attach($member);
        $task = $this->task($project, ['status' => TaskStatus::Belum, 'assignee_id' => $project->manager_id, 'start_date' => '2026-12-24', 'due_date' => '2026-12-30']);
        $url = "/proyek/$project->id/draf";
        // Pengajuan lain menang di antara pemeriksaan pertama dan penulisannya.
        Event::listen(TransactionBeginning::class, fn () => DB::table('projects')->where('id', $project->id)->update(['status' => ProjectStatus::Diajukan->value]));
        $this->actingAs($project->manager);

        $this->put($url, self::DETAILS)->assertForbidden();
        $this->post("$url/prd", ['file' => $this->prd()])->assertForbidden();
        $this->patch("$url/pembagian", ['task_id' => $task->id, 'assignee_id' => $member->id])->assertForbidden();
        $this->delete($url)->assertForbidden();

        $this->assertSame([0, $project->manager_id], [$project->fresh()->budget, $task->fresh()->assignee_id]);
    }

    public function test_a_proposal_is_not_approved_with_a_budget_that_changed_after_it_was_sent(): void
    {
        $project = $this->project(['status' => ProjectStatus::Diajukan, 'budget' => 1_000_000, 'end_date' => '2027-03-31']);
        $approval = $this->approval($project, ApprovalType::ProyekBaru, '1000000');
        $project->update(['budget' => 9_000_000]);
        $this->actingAs($this->user(Role::KepalaIct));

        $this->post("/persetujuan/$approval->id", ['approve' => true])->assertSessionHasErrors('approval');
        $this->assertSame(ProjectStatus::Diajukan, $project->fresh()->status);
        $this->post("/persetujuan/$approval->id", ['approve' => false, 'note' => 'Ajukan ulang'])->assertSessionHasNoErrors();
    }
}
