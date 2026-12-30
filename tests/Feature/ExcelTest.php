<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Notice;
use App\Models\Project;
use App\Support\Excel;
use DateTimeImmutable;
use Illuminate\Http\UploadedFile;
use Illuminate\Testing\TestResponse;
use OpenSpout\Common\Entity\Cell;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Reader\XLSX\Reader;
use OpenSpout\Writer\XLSX\Writer;
use Tests\TestCase;
use ZipArchive;

class ExcelTest extends TestCase
{
    private const TASK = ['Tahap', 'Judul tugas', 'Deskripsi', 'Penanggung jawab', 'Mulai', 'Tenggat', 'Menunggu'];

    private const EXPENSE = ['Tanggal', 'Kategori', 'Jumlah', 'Keterangan'];

    private function file(array ...$rows): UploadedFile
    {
        $path = tempnam(sys_get_temp_dir(), 'px');
        $writer = new Writer;
        $writer->openToFile($path);
        foreach ($rows as $row) {
            $writer->addRow(Row::fromValues($row));
        }
        $writer->close();
        $file = UploadedFile::fake()->createWithContent('data.xlsx', file_get_contents($path));
        unlink($path);

        return $file;
    }

    /** @return array<string, list<list<Cell>>> nama lembar => baris */
    private function sheets(TestResponse $response): array
    {
        $path = $response->assertOk()->baseResponse->getFile()->getPathname();
        $reader = new Reader;
        $reader->open($path);
        $sheets = [];
        foreach ($reader->getSheetIterator() as $sheet) {
            foreach ($sheet->getRowIterator() as $row) {
                $sheets[$sheet->getName()][] = $row->getCells();
            }
        }
        $reader->close();
        unlink($path);

        return $sheets;
    }

    private function values(array $cells): array
    {
        return array_map(fn (Cell $cell) => $cell->getValue(), $cells);
    }

    public function test_exported_tasks_can_be_imported_into_another_project(): void
    {
        $manager = $this->user(Role::Manajer, $this->unit());
        $from = $this->project(['manager_id' => $manager->id]);
        $member = $this->user(Role::Anggota, $this->unit());
        $base = $this->task($from, ['title' => 'Pondasi', 'assignee_id' => $member->id]);
        $base->dependencies()->attach($this->task($from, ['title' => 'Survei', 'assignee_id' => $member->id, 'start_date' => '2026-12-05']));
        $export = $this->actingAs($manager)->get("/proyek/$from->id/ekspor")->assertOk()->baseResponse->getFile();
        $file = UploadedFile::fake()->createWithContent('proyek.xlsx', $export->getContent());
        unlink($export->getPathname());

        $to = $this->project(['name' => 'Gudang dua', 'manager_id' => $manager->id]);
        $to->members()->attach($member);
        $this->post("/tugas/proyek/$to->id/impor/tugas", ['file' => $file])->assertSessionHasNoErrors()->assertSessionHas('message', '2 task di-import.');
        [$survey, $base] = $to->tasks()->orderBy('id')->get();
        // Urutannya mengikuti tanggal mulai, bukan urutan dibuatnya.
        $this->assertSame('Survei', $survey->title);
        $this->assertSame([$survey->id], $base->dependencies->pluck('id')->all());
        $this->assertSame([$member->id, TaskStatus::Belum, '2026-12-10'], [$base->assignee_id, $base->status, $base->start_date->toDateString()]);
        $this->assertSame('2 task baru untuk Anda', Notice::where('user_id', $member->id)->where('project_id', $to->id)->sole()->title);

        $this->post("/tugas/proyek/$to->id/impor/tugas", ['file' => $file])->assertSessionHas('message', 'Tidak ada task baru. 2 di-skip karena sudah ada.');
        $this->assertSame(2, $to->tasks()->count());
    }

    public function test_one_wrong_row_stops_the_whole_import(): void
    {
        $project = $this->project();
        $name = $project->manager->name;
        $this->actingAs($project->manager)->post("/tugas/proyek/$project->id/impor/tugas", ['file' => $this->file(
            ['Rencana kerja'],
            [],
            self::TASK,
            ['Persiapan', 'Benar', null, $name, '23/12/2026', '2026-12-30', null],
            [],
            ['Persiapan', 'Orang asing', null, 'Siapa Dia', '23/12/2026', '24/12/2026', null],
            ['Persiapan', 'Kelewat', null, $name, '23/12/2026', '01/03/2027', null],
        )])->assertSessionHasErrors('file');
        $error = session('errors')->first('file');
        // Nomor barisnya sama dengan yang terlihat di Excel, termasuk baris kosong.
        $this->assertStringContainsString('Baris 6: Siapa Dia belum masuk tim project ini.', $error);
        $this->assertStringContainsString('Baris 7: Deadline melewati deadline project.', $error);
        $this->assertStringNotContainsString('Baris 4', $error);
        $this->assertSame(0, $project->tasks()->count());
    }

    public function test_waiting_loops_and_unknown_titles_are_rejected(): void
    {
        $project = $this->project();
        $email = $project->manager->email;
        $row = fn (string $title, string $after) => ['Persiapan', $title, null, $email, '23/12/2026', '24/12/2026', $after];
        $this->actingAs($project->manager)->post("/tugas/proyek/$project->id/impor/tugas", ['file' => $this->file(self::TASK, $row('A', 'B'), $row('B', 'A'))])->assertSessionHasErrors('file');
        $this->assertStringContainsString('menunggu dirinya sendiri', session('errors')->first('file'));
        $this->post("/tugas/proyek/$project->id/impor/tugas", ['file' => $this->file(self::TASK, $row('A', 'Hilang'))])->assertSessionHasErrors('file');
        $this->assertStringContainsString('"Hilang" di kolom Menunggu tidak ditemukan', session('errors')->first('file'));
        $this->assertSame(0, $project->tasks()->count());
    }

    public function test_expenses_are_imported_and_counted_once(): void
    {
        $project = $this->project();
        $rows = [
            self::EXPENSE,
            [new DateTimeImmutable('2026-12-20'), 'material', 250_000, 'Semen'],
            ['21/12/2026', 'Material', 'Rp 1.500.000', 'Besi'],
        ];
        $this->actingAs($project->manager);
        $this->post("/proyek/$project->id/impor/pengeluaran", ['file' => $this->file(...$rows)])->assertSessionHasNoErrors();
        $this->assertSame(1_750_000, $project->refresh()->spent);
        $this->assertSame(['2026-12-20', '2026-12-21'], $project->expenses()->orderBy('id')->get()->map(fn ($e) => $e->spent_on->toDateString())->all());
        $this->post("/proyek/$project->id/impor/pengeluaran", ['file' => $this->file(...$rows)])->assertSessionHasNoErrors();
        $this->assertSame(1_750_000, $project->refresh()->spent);

        $this->post("/proyek/$project->id/impor/pengeluaran", ['file' => $this->file(self::EXPENSE, ['24/12/2026', 'Hiburan', '12,5', null])])->assertSessionHasErrors('file');
        $this->assertStringContainsString('Tanggal expense tidak boleh setelah hari ini.', session('errors')->first('file'));
        $this->assertSame(2, $project->expenses()->count());
    }

    public function test_dates_and_amounts_are_read_strictly(): void
    {
        $this->assertSame('2026-12-31', Excel::date('31/12/2026'));
        $this->assertSame('2026-12-31', Excel::date(46387));
        $this->assertSame('besok', Excel::date('besok'));
        $this->assertSame(1_500_000, Excel::money('Rp 1.500.000,00'));
        $this->assertSame(1_500_000, Excel::money('1,500,000'));
        // Tidak menebak: 1.5 bisa berarti satu setengah juta atau satu setengah rupiah.
        $this->assertSame('1.5', Excel::money('1.5'));
        $this->assertSame('-500', Excel::money('-500'));
    }

    public function test_broken_or_foreign_files_give_a_clear_message(): void
    {
        $project = $this->project();
        $url = "/tugas/proyek/$project->id/impor/tugas";
        $this->actingAs($project->manager)->post($url)->assertSessionHasErrors('file');
        $this->post($url, ['file' => UploadedFile::fake()->createWithContent('data.xlsx', 'bukan excel')])->assertSessionHasErrors(['file' => 'File ini tidak bisa dibaca. Buka di Excel, save ulang sebagai .xlsx, lalu coba lagi.']);
        $this->post($url, ['file' => UploadedFile::fake()->createWithContent('data.csv', 'a,b')])->assertSessionHasErrors('file');
        $this->post($url, ['file' => $this->file(['Nama', 'Nilai'], ['A', 1])])->assertSessionHasErrors('file');
        $this->assertStringContainsString('Kolom Tahap, Judul tugas', session('errors')->first('file'));
        $this->post($url, ['file' => $this->file(self::TASK)])->assertSessionHasErrors(['file' => 'Belum ada data di bawah header kolomnya.']);
    }

    public function test_text_is_never_exported_as_a_formula(): void
    {
        $project = $this->project(['name' => '=1+1']);
        $this->task($project, ['title' => '=HYPERLINK("http://jahat.test","klik")']);
        $this->actingAs($project->manager);
        // Isi berkasnya diperiksa langsung, karena pembacanya menganggap semua teks berawalan "=" sebagai rumus.
        foreach (["/proyek/$project->id/ekspor", '/proyek/ekspor'] as $url) {
            $path = $this->get($url)->assertOk()->baseResponse->getFile()->getPathname();
            $zip = new ZipArchive;
            $zip->open($path);
            $xml = implode(array_map(fn (int $i) => str_contains($zip->getNameIndex($i), 'worksheets/sheet') ? $zip->getFromIndex($i) : '', range(0, $zip->numFiles - 1)));
            $zip->close();
            unlink($path);
            $this->assertStringContainsString('<is><t>=1+1</t></is>', $xml);
            $this->assertStringNotContainsString('<f>', $xml);
        }
    }

    public function test_exports_follow_the_viewers_access(): void
    {
        $mine = $this->project(['name' => 'Milik saya']);
        $other = $this->project(['name' => 'Unit lain', 'unit_id' => $this->unit('Kalla Toyota')->id]);
        $names = fn (string $url) => array_map(fn (array $cells) => $cells[0]->getValue(), array_slice($this->sheets($this->get($url))['Project'], 1));
        $this->actingAs($mine->manager);
        $this->assertSame(['Milik saya'], $names('/proyek/ekspor'));
        $this->assertSame([], $names("/proyek/ekspor?proyek=$other->id"));
        $this->get("/proyek/$other->id/ekspor")->assertForbidden();
        $this->get("/tugas/proyek/$other->id/impor/tugas")->assertForbidden();
        $this->post("/tugas/proyek/$other->id/impor/tugas")->assertForbidden();
        $this->post("/proyek/$other->id/impor/pengeluaran")->assertForbidden();

        // Pengguna boleh mengekspor, tidak boleh mengimpor.
        $this->actingAs($this->user(Role::Pengguna));
        $this->assertSame(['Milik saya'], $names('/proyek/ekspor'));
        $this->post("/tugas/proyek/$mine->id/impor/tugas")->assertForbidden();
    }

    public function test_blank_files_carry_the_columns_the_import_reads(): void
    {
        $project = $this->project();
        $this->actingAs($project->manager);
        $this->assertSame(self::TASK, $this->values($this->sheets($this->get("/tugas/proyek/$project->id/impor/tugas"))['Tugas'][0]));
        $this->assertSame(self::EXPENSE, $this->values($this->sheets($this->get("/proyek/$project->id/impor/pengeluaran"))['Pengeluaran'][0]));
        $this->get("/proyek/$project->id/impor/lain")->assertNotFound();
        $this->assertSame(1, Project::count());
    }

    public function test_a_sheet_padded_with_endless_rows_is_refused(): void
    {
        $project = $this->project();
        // Baris kosong dulu tidak dihitung, jadi berkas kecil bisa membuat server membaca tanpa henti.
        $file = $this->file(self::TASK, ...[...array_fill(0, 20000, ['']), ['Persiapan', 'Pasang rak']]);

        $this->actingAs($project->manager)->post("/tugas/proyek/$project->id/impor/tugas", ['file' => $file])
            ->assertSessionHasErrors(['file' => 'Sheet ini punya lebih dari 20000 baris. Hapus baris kosong di bawah data, lalu coba lagi.']);
    }

    public function test_rows_formatted_far_below_the_data_do_not_block_an_import(): void
    {
        $project = $this->project();
        $row = fn (string $title) => ['Persiapan', $title, null, $project->manager->name, '23/12/2026', '2026-12-30', null];
        $file = $this->file(self::TASK, $row('Atas'), ...[...array_fill(0, 6000, ['']), $row('Bawah')]);

        $this->actingAs($project->manager)->post("/tugas/proyek/$project->id/impor/tugas", ['file' => $file])->assertSessionHasNoErrors();
        $this->assertSame(2, $project->tasks()->count());
    }
}
