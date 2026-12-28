<?php

namespace App\Http\Controllers;

use App\Enums\ProjectStatus;
use App\Enums\TaskStatus;
use App\Models\Expense;
use App\Models\Notice;
use App\Models\Project;
use App\Models\Risk;
use App\Models\Task;
use App\Models\User;
use App\Support\Excel;
use App\Support\Present;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Validator;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/** Ekspor daftar proyek dan satu proyek, serta impor tugas dan pengeluaran. Impor disimpan semua atau tidak sama sekali. */
class ExcelController extends Controller
{
    /** Judul kolom => lebarnya. Kolom impor sama dengan kolom ekspornya, supaya hasil ekspor bisa dipakai lagi. */
    private const TASKS = ['Tahap' => 18, 'Judul tugas' => 38, 'Deskripsi' => 44, 'Penanggung jawab' => 24, 'Mulai' => 13, 'Tenggat' => 13, 'Menunggu' => 38];

    private const EXPENSES = ['Tanggal' => 13, 'Kategori' => 20, 'Jumlah' => 18, 'Keterangan' => 48];

    private const OPTIONAL = ['Deskripsi', 'Menunggu'];

    /** proyek: nomor proyek yang sedang tampil, dipisah koma. Tanpa itu, semua proyek yang boleh dilihat. */
    public function projects(Request $request): BinaryFileResponse
    {
        $only = is_string($request->query('proyek')) ? array_map(intval(...), explode(',', $request->query('proyek'))) : null;
        $projects = Project::visibleTo($request->user())->withHealth()->with(['unit', 'manager'])
            ->when($only, fn ($q) => $q->whereKey($only))->orderBy('name')->get();

        return Excel::download('Daftar proyek '.today()->toDateString(), ['Proyek' => [
            ['Proyek' => 38, 'Unit pengguna' => 26, 'Sektor' => 24, 'Manajer' => 22, 'Status' => 13, 'Kondisi' => 16, 'Hari terlambat' => 15, 'Mulai' => 13, 'Tenggat' => 13, 'Tugas' => 9, 'Selesai' => 9, 'Terhambat' => 11, 'Progres (%)' => 12, 'Anggaran (Rp)' => 20, 'Realisasi (Rp)' => 20, 'Sisa anggaran (Rp)' => 20],
            $projects->map(fn (Project $p) => [
                $p->name, $p->unit->name, $p->unit->sector, $p->manager->name, ucfirst($p->status->value), self::condition($p), $p->daysLate(),
                $p->start_date, $p->end_date, $p->tasks_count, $p->done_count, $p->blocked_count, $p->progress(), $p->budget, $p->spent, $p->budget - $p->spent,
            ]),
        ]]);
    }

    public function project(Project $project): BinaryFileResponse
    {
        Gate::authorize('view', $project);
        $project = Project::withHealth()->with(['unit', 'manager', 'tasks.assignee', 'tasks.dependencies', 'budgetItems', 'risks.owner'])->findOrFail($project->id);
        $expenses = $project->expenses()->orderBy('spent_on')->orderBy('id')->get();
        $plan = $project->budgetItems->pluck('amount', 'category');
        $used = $expenses->groupBy('category')->map->sum('amount');

        return Excel::download(str_replace(['/', '\\', '%'], '-', $project->name).' '.today()->toDateString(), [
            'Ringkasan' => [['Bagian' => 22, 'Isi' => 60], [
                ['Proyek', $project->name], ['Deskripsi', $project->description], ['Unit pengguna', $project->unit->name], ['Manajer', $project->manager->name],
                ['Status', ucfirst($project->status->value)], ['Kondisi', self::condition($project)], ['Mulai', $project->start_date], ['Tenggat', $project->end_date],
                ['Tugas selesai', "$project->done_count dari $project->tasks_count"], ['Anggaran (Rp)', $project->budget], ['Realisasi (Rp)', $project->spent],
            ]],
            'Tugas' => [self::TASKS + ['Status' => 13, 'Alasan terhambat' => 44], $project->tasks->sortBy([['start_date', 'asc'], ['id', 'asc']])->map(fn (Task $t) => [
                $t->phase, $t->title, $t->description, $t->assignee->name, $t->start_date, $t->due_date,
                $t->dependencies->pluck('title')->implode('; '), $t->status === TaskStatus::Belum ? 'Belum mulai' : ucfirst($t->status->value), $t->blocked_reason,
            ])],
            'Anggaran' => [['Kategori' => 22, 'Rencana (Rp)' => 20, 'Realisasi (Rp)' => 20, 'Sisa (Rp)' => 20], collect(Expense::CATEGORIES)
                ->filter(fn (string $c) => $plan->has($c) || $used->has($c))
                ->map(fn (string $c) => [$c, $plan->get($c), $used->get($c, 0), $plan->has($c) ? $plan[$c] - $used->get($c, 0) : null])],
            'Pengeluaran' => [self::EXPENSES, $expenses->map(fn (Expense $e) => [$e->spent_on, $e->category, $e->amount, $e->note])],
            'Risiko' => [['Risiko' => 40, 'Tingkat' => 11, 'Kemungkinan dan dampak' => 38, 'Penanganan' => 56, 'Penanggung jawab' => 24, 'Status' => 12], $project->risks->map(fn (Risk $r) => [
                $r->title, ucfirst($r->level()), $r->rating(), $r->mitigation, $r->owner->name, ucfirst($r->status),
            ])],
        ]);
    }

    /** Contoh berkas: judul kolom yang tinggal diisi, dan lembar petunjuk berisi pilihan yang berlaku di proyek ini. */
    public function blank(Project $project, string $kind): BinaryFileResponse
    {
        Gate::authorize('manage', $project);
        $date = $project->start_date->max(today()->min($project->end_date));
        $help = ['Kolom' => 22, 'Cara mengisi' => 62, 'Contoh' => 38];

        return $kind === 'tugas'
            ? Excel::download("Impor tugas $project->id", ['Tugas' => [self::TASKS, []], 'Petunjuk' => [$help, [
                ['Tahap', 'Wajib. Tahap yang belum ada akan dibuat.', $project->tasks()->value('phase') ?? 'Persiapan'],
                ['Judul tugas', 'Wajib. Tugas dengan tahap dan judul yang sudah ada di proyek dilewati.', 'Survei lokasi'],
                ['Deskripsi', 'Boleh kosong.', null],
                ['Penanggung jawab', 'Wajib. Nama lengkap atau email anggota tim: '.$project->members->pluck('name')->implode(', ').'.', $project->manager->name],
                ['Mulai', "Wajib. Paling awal {$project->start_date->format('d/m/Y')}, saat proyek dimulai.", $date],
                ['Tenggat', "Wajib. Paling akhir {$project->end_date->format('d/m/Y')}, tenggat proyek.", $date],
                ['Menunggu', 'Boleh kosong. Judul tugas yang harus selesai lebih dulu, dipisah titik koma.', 'Survei lokasi; Pengurusan izin'],
            ]]])
            : Excel::download("Impor pengeluaran $project->id", ['Pengeluaran' => [self::EXPENSES, []], 'Petunjuk' => [$help, [
                ['Tanggal', 'Wajib. Tidak boleh setelah hari ini.', today()],
                ['Kategori', 'Wajib. Salah satu dari: '.implode(', ', Expense::CATEGORIES).'.', Expense::CATEGORIES[0]],
                ['Jumlah', 'Wajib. Rupiah bulat, tanpa sen.', 12_500_000],
                ['Keterangan', 'Wajib. Untuk apa uangnya dipakai.', 'Upah kerja minggu pertama'],
            ]]]);
    }

    public function tasks(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('manage', $project);
        $rows = $this->rows($request, self::TASKS);

        [$added, $skipped] = DB::transaction(function () use ($project, $rows, $request) {
            // Proyek dikunci, supaya berkas yang sama tidak masuk dua kali bila tombolnya tertekan dua kali.
            $project = Project::whereKey($project->id)->lockForUpdate()->firstOrFail();
            $people = $project->members->flatMap(fn (User $u) => [[mb_strtolower($u->name), $u->id], [mb_strtolower($u->email), $u->id]])->groupBy(0)->map->pluck(1);
            $key = fn (?string $phase, ?string $title) => mb_strtolower("$phase|$title");
            $known = $project->tasks()->get()->keyBy(fn (Task $t) => $key($t->phase, $t->title));
            $errors = $created = [];
            $skipped = 0;

            foreach ($rows as $number => $row) {
                $data = ['phase' => self::text($row['Tahap']), 'title' => self::text($row['Judul tugas']), 'description' => self::text($row['Deskripsi']), 'start_date' => Excel::date($row['Mulai']), 'due_date' => Excel::date($row['Tenggat'])];
                if ($known->has($key($data['phase'], $data['title']))) {
                    $skipped++;

                    continue;
                }
                $name = self::text($row['Penanggung jawab']);
                $owners = $people->get(mb_strtolower((string) $name), collect());
                $wrong = array_filter([
                    $name === null ? 'Penanggung jawab wajib diisi.' : null,
                    $name !== null && $owners->isEmpty() ? "$name belum masuk tim proyek ini." : null,
                    $owners->count() > 1 ? "Ada lebih dari satu $name di tim. Tulis emailnya." : null,
                    ...Validator::make($data, Arr::except(Task::rules($project), ['depends_on', 'depends_on.*', 'assignee_id']), Task::MESSAGES)->errors()->all(),
                ]);
                if ($wrong) {
                    $errors[] = "Baris $number: ".implode(' ', $wrong);

                    continue;
                }
                $task = $project->tasks()->create($data + ['assignee_id' => $owners[0], 'status' => TaskStatus::Belum]);
                $known[$key($task->phase, $task->title)] = $task;
                $created[$number] = $task;
            }

            $titles = $known->groupBy(fn (Task $t) => mb_strtolower($t->title));
            foreach ($errors ? [] : $created as $number => $task) {
                $before = [];
                foreach (preg_split('/\s*[;\n]\s*/', (string) $rows[$number]['Menunggu'], -1, PREG_SPLIT_NO_EMPTY) as $title) {
                    $match = $titles->get(mb_strtolower($title), collect());
                    if ($match->count() !== 1) {
                        $errors[] = "Baris $number: ".($match->isEmpty() ? "Tugas \"$title\" di kolom Menunggu tidak ditemukan." : "Ada lebih dari satu tugas berjudul \"$title\". Atur tugas yang ditunggu di aplikasi.");
                    } else {
                        $before[] = $match[0]->id;
                    }
                }
                $task->dependencies()->sync($before);
            }
            foreach ($errors ? [] : $created as $number => $task) {
                if ($task->loops($task->dependencies()->pluck('tasks.id')->all())) {
                    $errors[] = "Baris $number: \"$task->title\" akhirnya menunggu dirinya sendiri. Periksa kolom Menunggu.";
                }
            }
            if ($errors) {
                Excel::reject($errors);
            }

            if ($created) {
                $count = count($created);
                $project->log($request->user(), 'tugas', "mengimpor $count tugas dari Excel", collect($created)->pluck('title')->take(5)->implode("\n").($count > 5 ? "\ndan ".($count - 5).' lainnya' : ''));
                // Selama persiapan, penanggung jawab baru dikabari saat proyeknya mulai.
                foreach ($project->status === ProjectStatus::Persiapan ? [] : collect($created)->groupBy('assignee_id') as $id => $list) {
                    /** @var Collection<int, Task> $list */
                    Notice::send([$id], $request->user(), 'tugas', $list->count() === 1 ? "Tugas baru: {$list[0]->title}" : "{$list->count()} tugas baru untuk Anda", $project->name, $list->count() === 1 ? $list[0]->url() : "/proyek/$project->id/tugas", $project);
                }
            }

            return [count($created), $skipped];
        });

        return back()->with('message', self::result($added, 'tugas', $skipped));
    }

    public function expenses(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('run', $project);
        $rows = $this->rows($request, self::EXPENSES);
        $categories = collect(Expense::CATEGORIES)->keyBy(fn (string $c) => mb_strtolower($c));

        [$added, $skipped] = $project->changeExpenses($request->user(), function (Project $project) use ($rows, $categories, $request) {
            $key = fn (array $e) => mb_strtolower(implode('|', [$e['spent_on'], $e['category'], $e['amount'], $e['note']]));
            // Hanya yang sudah tercatat yang dilewati. Dua baris sama di satu berkas bisa memang dua pembelian.
            $known = $project->expenses()->get()->map(fn (Expense $e) => $key(['spent_on' => $e->spent_on->toDateString()] + $e->only('category', 'amount', 'note')))->flip();
            $errors = $new = [];
            foreach ($rows as $number => $row) {
                $category = self::text($row['Kategori']);
                $data = ['spent_on' => Excel::date($row['Tanggal']), 'category' => $categories->get(mb_strtolower((string) $category), $category), 'amount' => Excel::money($row['Jumlah']), 'note' => self::text($row['Keterangan'])];
                $check = Validator::make($data, Expense::rules(), Expense::MESSAGES, ['note' => 'keterangan']);
                if ($check->fails()) {
                    $errors[] = "Baris $number: ".implode(' ', $check->errors()->all());
                } elseif (! $known->has($key($data))) {
                    $new[] = $data;
                }
            }
            if ($errors) {
                Excel::reject($errors);
            }
            foreach ($new as $data) {
                $project->expenses()->create($data + ['user_id' => $request->user()->id]);
            }
            if ($new) {
                $project->log($request->user(), 'anggaran', 'mengimpor '.count($new).' pengeluaran dari Excel', 'Jumlahnya '.Present::rupiah(array_sum(array_column($new, 'amount'))));
            }

            return [count($new), count($rows) - count($new)];
        });

        return back()->with('message', self::result($added, 'pengeluaran', $skipped));
    }

    private function rows(Request $request, array $columns): array
    {
        $request->validate(['file' => 'required|file|max:5120|extensions:xlsx'], [
            'file.max' => 'Ukuran berkas paling besar 5 MB.',
            'file.extensions' => 'Pakai berkas Excel .xlsx. Berkas .xls atau .csv bisa disimpan ulang sebagai .xlsx.',
        ]);

        return Excel::read($request->file('file'), array_map(fn (string $title) => ! in_array($title, self::OPTIONAL, true), array_combine(array_keys($columns), array_keys($columns))));
    }

    /** Judul seperti "2026" terbaca sebagai angka. */
    private static function text(string|int|null $value): ?string
    {
        return $value === null ? null : (string) $value;
    }

    private static function result(int $added, string $what, int $skipped): string
    {
        return ($added ? "$added $what diimpor." : "Tidak ada $what baru.").($skipped ? " $skipped dilewati karena sudah ada." : '');
    }

    private static function condition(Project $project): ?string
    {
        return match ($project->condition()) {
            'terlambat' => 'Terlambat',
            'berisiko' => 'Berisiko',
            'sesuai' => 'Sesuai jadwal',
            default => null,
        };
    }
}
