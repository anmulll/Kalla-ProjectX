<?php

namespace App\Support;

use App\Enums\ApprovalStatus;
use App\Enums\ApprovalType;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\CalendarEvent;
use App\Models\Project;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * Data contoh untuk demo. Nama unit bisnis asli, sedangkan proyek, orang, dan angkanya fiktif.
 * Semua tanggal dihitung dari hari ini, jadi selalu ada proyek yang terlambat saat demo.
 */
class DemoData
{
    /** Satu akun per peran, semuanya terlibat di proyek Gudang Distribusi Kariango. */
    public const QUICK_LOGIN = [
        'nurhayati@projectx.test', 'syamsul@projectx.test', 'rahmat@projectx.test', 'irfan@projectx.test', 'ridwan@projectx.test',
    ];

    private const UNITS = [
        'karsa' => ['Bumi Karsa', 'Konstruksi'],
        'aspal' => ['Kalla Aspal', 'Material'],
        'toyota' => ['Kalla Toyota', 'Otomotif'],
        'properti' => ['Kalla Inti Karsa', 'Properti'],
        'energi' => ['Malea Energi', 'Energi'],
        'logistik' => ['Bumi Logistik Utama', 'Logistik'],
    ];

    private const PEOPLE = [
        'nurhayati' => ['Nurhayati Latief', Role::Direksi, null],
        'ridwan' => ['Ridwan Baso', Role::Pemantau, null],
        'syamsul' => ['Syamsul Bahri', Role::KepalaUnit, 'logistik'],
        'hasnah' => ['Hasnah Daeng', Role::KepalaUnit, 'karsa'],
        'amir' => ['Amir Patunru', Role::KepalaUnit, 'aspal'],
        'fitriani' => ['Fitriani Saleh', Role::KepalaUnit, 'toyota'],
        'yusran' => ['Yusran Halim', Role::KepalaUnit, 'properti'],
        'marwah' => ['Marwah Tahir', Role::KepalaUnit, 'energi'],
        'rahmat' => ['Rahmat Hidayat', Role::Manajer, 'logistik'],
        'andi' => ['Andi Tenri', Role::Manajer, 'karsa'],
        'suriani' => ['Suriani Mappa', Role::Manajer, 'aspal'],
        'dedi' => ['Dedi Kurniawan', Role::Manajer, 'toyota'],
        'nadia' => ['Nadia Rusdi', Role::Manajer, 'properti'],
        'taufik' => ['Taufik Ismail', Role::Manajer, 'energi'],
        'irfan' => ['Irfan Maulana', Role::Anggota, 'logistik'],
        'wulan' => ['Wulan Sari', Role::Anggota, 'logistik'],
        'asrul' => ['Asrul Sani', Role::Anggota, 'karsa'],
        'mira' => ['Mira Anggraini', Role::Anggota, 'karsa'],
        'jufri' => ['Jufri Rahman', Role::Anggota, 'aspal'],
        'lina' => ['Lina Marlina', Role::Anggota, 'toyota'],
        'bayu' => ['Bayu Pratama', Role::Anggota, 'properti'],
        'salma' => ['Salma Idris', Role::Anggota, 'energi'],
    ];

    /**
     * nama => [unit, manajer, status, mulai, tenggat, anggaran juta, realisasi juta, deskripsi, tugas].
     * Tugas: [tahap, judul, orang, mulai, tenggat, status, alasan]. Angka mulai dan tenggat = selisih hari dari hari ini.
     */
    private const PROJECTS = [
        'Gudang Distribusi Kariango' => ['logistik', 'rahmat', 'berjalan', -120, 35, 8400, 5210, 'Gudang transit seluas 2.400 m² untuk mempercepat pengiriman antarkabupaten.', [
            ['Persiapan', 'Survei lokasi dan pengukuran', 'wulan', -120, -106, 'selesai'],
            ['Persiapan', 'Pengurusan izin bangunan', 'rahmat', -108, -80, 'selesai'],
            ['Konstruksi', 'Pekerjaan pondasi', 'asrul', -80, -48, 'selesai'],
            ['Konstruksi', 'Pemasangan rangka baja', 'irfan', -47, -12, 'terhambat', 'Baja WF 300 tertahan di pelabuhan, pemasok baru bisa mengirim minggu depan.'],
            ['Konstruksi', 'Pemasangan atap dan dinding', 'irfan', -10, 8, 'belum'],
            ['Instalasi', 'Instalasi listrik dan penerangan', 'wulan', 4, 20, 'belum'],
            ['Instalasi', 'Pemasangan rak dan dok muat', 'irfan', 14, 28, 'belum'],
            ['Serah terima', 'Uji fungsi dan serah terima', 'rahmat', 27, 35, 'belum'],
        ]],
        'Sistem Pelacakan Armada' => ['logistik', 'rahmat', 'berjalan', -60, 70, 950, 410, 'Pelacakan posisi dan jadwal servis truk dari satu layar.', [
            ['Analisis', 'Wawancara kebutuhan pengemudi', 'wulan', -60, -48, 'selesai'],
            ['Analisis', 'Pemilihan perangkat GPS', 'irfan', -47, -34, 'selesai'],
            ['Pengembangan', 'Pemasangan GPS di 20 truk', 'irfan', -20, 6, 'berjalan'],
            ['Pengembangan', 'Peta posisi armada', 'irfan', -14, 12, 'berjalan'],
            ['Pengembangan', 'Pengingat jadwal servis', 'irfan', -2, 24, 'berjalan'],
            ['Uji coba', 'Uji coba rute Makassar–Parepare', 'wulan', 25, 45, 'belum'],
            ['Uji coba', 'Pelatihan petugas gudang', 'wulan', 46, 58, 'belum'],
            ['Peluncuran', 'Peluncuran ke semua armada', 'rahmat', 59, 70, 'belum'],
        ]],
        'Pelebaran Jalan Akses Pelabuhan' => ['karsa', 'andi', 'berjalan', -75, 90, 14200, 6350, 'Pelebaran jalan sepanjang 3,2 km dari dua menjadi empat lajur.', [
            ['Persiapan', 'Pemetaan utilitas bawah tanah', 'mira', -75, -60, 'selesai'],
            ['Persiapan', 'Rekayasa lalu lintas', 'andi', -62, -50, 'selesai'],
            ['Konstruksi', 'Galian dan timbunan segmen 1', 'asrul', -49, -15, 'selesai'],
            ['Konstruksi', 'Galian dan timbunan segmen 2', 'asrul', -14, 18, 'terhambat', 'Pipa air di KM 1,8 belum dipindahkan oleh pemiliknya.'],
            ['Konstruksi', 'Lapis pondasi agregat', 'asrul', -5, 34, 'berjalan'],
            ['Konstruksi', 'Pengaspalan', 'jufri', 35, 62, 'belum'],
            ['Penyelesaian', 'Marka dan rambu', 'mira', 63, 78, 'belum'],
            ['Penyelesaian', 'Pemeriksaan akhir', 'andi', 79, 90, 'belum'],
        ]],
        'Perumahan Karyawan Tahap 1' => ['karsa', 'andi', 'selesai', -260, -30, 6800, 6540, 'Pembangunan 24 unit rumah tipe 45.', [
            ['Persiapan', 'Pematangan lahan', 'asrul', -260, -225, 'selesai'],
            ['Konstruksi', 'Struktur 24 unit', 'asrul', -224, -120, 'selesai'],
            ['Konstruksi', 'Atap dan dinding', 'mira', -119, -75, 'selesai'],
            ['Penyelesaian', 'Instalasi air dan listrik', 'mira', -74, -48, 'selesai'],
            ['Penyelesaian', 'Serah terima unit', 'andi', -47, -30, 'selesai'],
        ]],
        'Pabrik Campuran Aspal Maros' => ['aspal', 'suriani', 'berjalan', -95, 48, 11500, 9020, 'Pabrik berkapasitas 60 ton per jam untuk wilayah utara.', [
            ['Persiapan', 'Izin lingkungan', 'suriani', -95, -62, 'selesai'],
            ['Konstruksi', 'Pondasi mesin', 'jufri', -61, -32, 'selesai'],
            ['Konstruksi', 'Perakitan pengering agregat', 'jufri', -31, -5, 'berjalan'],
            ['Konstruksi', 'Pemasangan tangki aspal', 'jufri', -12, 10, 'berjalan'],
            ['Instalasi', 'Panel kontrol dan kelistrikan', 'salma', 6, 24, 'belum'],
            ['Uji coba', 'Uji produksi pertama', 'suriani', 25, 38, 'belum'],
            ['Uji coba', 'Sertifikasi mutu campuran', 'suriani', 36, 48, 'belum'],
        ]],
        'Jembatan Timbang Digital' => ['aspal', 'suriani', 'berjalan', -40, 42, 780, 690, 'Penimbangan truk otomatis yang langsung tercatat.', [
            ['Persiapan', 'Pengadaan load cell', 'jufri', -40, -22, 'selesai'],
            ['Konstruksi', 'Pondasi platform timbang', 'asrul', -21, -3, 'selesai'],
            ['Konstruksi', 'Pemasangan platform', 'jufri', -2, 9, 'terhambat', 'Menunggu jadwal alat angkat 25 ton.'],
            ['Instalasi', 'Sambungan ke komputer gudang', 'suriani', 10, 24, 'belum'],
            ['Uji coba', 'Kalibrasi dan sertifikasi', 'suriani', 25, 42, 'belum'],
        ]],
        'Aplikasi Booking Servis' => ['toyota', 'dedi', 'berjalan', -50, 60, 640, 280, 'Pelanggan memesan jadwal servis dari ponsel.', [
            ['Analisis', 'Riset alur bengkel', 'lina', -50, -40, 'selesai'],
            ['Desain', 'Desain layar pemesanan', 'lina', -39, -24, 'selesai'],
            ['Pengembangan', 'Jadwal dan kapasitas bengkel', 'dedi', -23, 5, 'berjalan'],
            ['Pengembangan', 'Pemesanan dari ponsel', 'lina', -10, 16, 'berjalan'],
            ['Pengembangan', 'Pengingat servis', 'lina', 12, 30, 'belum'],
            ['Uji coba', 'Uji coba di satu bengkel', 'dedi', 31, 48, 'belum'],
            ['Peluncuran', 'Peluncuran ke semua bengkel', 'dedi', 49, 60, 'belum'],
        ]],
        'Dealer Baru Palopo' => ['toyota', 'dedi', 'diajukan', 21, 260, 18500, 0, 'Dealer dan bengkel baru untuk melayani wilayah Luwu Raya.', []],
        'Renovasi Lobi Gedung Kantor' => ['properti', 'nadia', 'berjalan', -70, 22, 1250, 1348, 'Pembaruan lobi, area tunggu, dan akses kursi roda.', [
            ['Desain', 'Desain interior', 'bayu', -70, -52, 'selesai'],
            ['Konstruksi', 'Pembongkaran lantai lama', 'bayu', -51, -40, 'selesai'],
            ['Konstruksi', 'Pemasangan lantai granit', 'bayu', -39, -14, 'selesai'],
            ['Konstruksi', 'Jalur dan lift kursi roda', 'nadia', -20, 4, 'berjalan'],
            ['Penyelesaian', 'Pencahayaan dan papan petunjuk', 'bayu', 1, 14, 'belum'],
            ['Penyelesaian', 'Serah terima area', 'nadia', 15, 22, 'belum'],
        ]],
        'Pemeliharaan Turbin Unit 2' => ['energi', 'taufik', 'berjalan', -28, 32, 3900, 1480, 'Pemeliharaan besar tahunan agar unit siap di musim hujan.', [
            ['Persiapan', 'Pemesanan suku cadang', 'taufik', -28, -10, 'selesai'],
            ['Persiapan', 'Rencana keselamatan kerja', 'salma', -26, -16, 'selesai'],
            ['Pekerjaan', 'Pembongkaran rotor', 'salma', -8, 3, 'berjalan'],
            ['Pekerjaan', 'Penggantian bantalan', 'salma', 4, 13, 'belum'],
            ['Pekerjaan', 'Perakitan dan penyelarasan', 'taufik', 14, 24, 'belum'],
            ['Uji coba', 'Uji putar dan sinkronisasi', 'taufik', 25, 32, 'belum'],
        ]],
    ];

    public static function seed(): void
    {
        DB::transaction(function () {
            $units = [];
            foreach (self::UNITS as $key => [$name, $sector]) {
                $units[$key] = Unit::updateOrCreate(['name' => $name], ['sector' => $sector])->id;
            }

            $password = Hash::make(config('projectx.demo_password') ?: Str::random(40));
            foreach (self::PEOPLE as $key => [$name, $role, $unit]) {
                $user = User::firstOrNew(['email' => "$key@projectx.test"]);
                $user->forceFill(['name' => $name, 'role' => $role, 'unit_id' => $unit ? $units[$unit] : null, 'password' => $password])->save();
            }

            self::fill();
        });
    }

    /** Mengembalikan proyek dan kalender. Akun tidak disentuh supaya presenter tetap masuk. */
    public static function reset(): void
    {
        DB::transaction(function () {
            CalendarEvent::query()->delete();
            Project::query()->delete();
            self::fill();
        });
    }

    private static function fill(): void
    {
        $units = Unit::pluck('id', 'name');
        $people = User::all()->keyBy(fn (User $u) => Str::before($u->email, '@'))->map->id;
        $day = fn (int $offset) => today()->addDays($offset);
        $projects = [];

        foreach (self::PROJECTS as $name => [$unit, $manager, $status, $start, $end, $budget, $spent, $description, $tasks]) {
            $project = $projects[$name] = Project::create([
                'name' => $name, 'description' => $description,
                'unit_id' => $units[self::UNITS[$unit][0]], 'manager_id' => $people[$manager], 'status' => $status,
                'start_date' => $day($start), 'end_date' => $day($end),
                'budget' => $budget * 1_000_000, 'spent' => $spent * 1_000_000,
            ]);
            $project->members()->attach(collect($tasks)->pluck(2)->push($manager)->unique()->map(fn ($key) => $people[$key]));
            foreach ($tasks as $task) {
                $project->tasks()->create([
                    'phase' => $task[0], 'title' => $task[1], 'assignee_id' => $people[$task[2]],
                    'start_date' => $day($task[3]), 'due_date' => $day($task[4]),
                    'status' => TaskStatus::from($task[5]), 'blocked_reason' => $task[6] ?? null,
                ]);
            }
        }

        self::approvals($projects, $people, $day);
        self::conversation($projects, $people);
        self::events($projects, $people, $day);
    }

    private static function approvals(array $projects, $people, callable $day): void
    {
        $scale = $projects['Jembatan Timbang Digital'];
        $scale->approvals()->create([
            'requested_by' => $people['suriani'], 'type' => ApprovalType::Anggaran, 'status' => ApprovalStatus::Menunggu,
            'old_value' => $scale->budget, 'new_value' => 860_000_000,
            'reason' => 'Sewa alat angkat 25 ton belum masuk anggaran awal.',
        ]);
        $projects['Dealer Baru Palopo']->approvals()->create([
            'requested_by' => $people['fitriani'], 'type' => ApprovalType::ProyekBaru, 'status' => ApprovalStatus::Menunggu,
            'reason' => 'Pelanggan di Luwu Raya harus menempuh lebih dari 5 jam ke bengkel terdekat.',
        ]);

        $road = $projects['Pelebaran Jalan Akses Pelabuhan'];
        $road->approvals()->forceCreate([
            'requested_by' => $people['andi'], 'type' => ApprovalType::Jadwal, 'status' => ApprovalStatus::Disetujui,
            'old_value' => $day(76)->toDateString(), 'new_value' => $road->end_date->toDateString(),
            'reason' => 'Curah hujan tinggi menghentikan galian selama dua minggu.',
            'decided_by' => $people['hasnah'], 'decided_at' => now()->subDays(9), 'created_at' => now()->subDays(11),
        ]);
        $lobby = $projects['Renovasi Lobi Gedung Kantor'];
        $lobby->approvals()->forceCreate([
            'requested_by' => $people['nadia'], 'type' => ApprovalType::Anggaran, 'status' => ApprovalStatus::Ditolak,
            'old_value' => $lobby->budget, 'new_value' => 1_500_000_000,
            'reason' => 'Harga granit naik dan ada tambahan lift kursi roda.',
            'decided_by' => $people['yusran'], 'decided_at' => now()->subDays(6), 'created_at' => now()->subDays(8),
            'note' => 'Sertakan dulu perbandingan harga dari tiga pemasok.',
        ]);
    }

    private static function conversation(array $projects, $people): void
    {
        $notes = [
            ['Pelebaran Jalan Akses Pelabuhan', 'ridwan', 'Mohon foto kondisi KM 1,8 ditambahkan di dokumen.'],
            ['Pelebaran Jalan Akses Pelabuhan', 'andi', 'Sudah dijadwalkan bersama pemilik pipa pekan ini.'],
            ['Renovasi Lobi Gedung Kantor', 'nurhayati', 'Realisasi sudah di atas anggaran. Apa rencana penutupannya?'],
            ['Aplikasi Booking Servis', 'fitriani', 'Layar pemesanannya mudah dipahami. Lanjutkan ke uji coba.'],
        ];
        foreach ($notes as $i => [$project, $author, $body]) {
            $projects[$project]->feedback()->forceCreate(['author_id' => $people[$author], 'body' => $body, 'created_at' => now()->subDays(5 - $i)]);
        }

        foreach ($projects as $project) {
            $slug = Str::slug($project->name);
            $project->documents()->createMany([
                ['added_by' => $project->manager_id, 'name' => 'Kerangka acuan kerja', 'kind' => 'Kontrak', 'url' => "https://example.com/$slug/kak"],
                ['added_by' => $project->manager_id, 'name' => 'Laporan bulan terakhir', 'kind' => 'Laporan', 'url' => "https://example.com/$slug/laporan"],
            ]);
        }
    }

    private static function events(array $projects, $people, callable $day): void
    {
        $events = [
            [null, 'nurhayati', 'meeting', 'Tinjauan proyek bulanan', 5, '09:00', 120, 'Ruang Rapat Utama', ['syamsul', 'hasnah', 'amir', 'fitriani', 'yusran', 'marwah']],
            [null, 'nurhayati', 'event', 'Hari keselamatan kerja', 12, '08:00', 240, 'Aula', ['ridwan']],
            ['Gudang Distribusi Kariango', 'rahmat', 'meeting', 'Rapat pengiriman baja', 1, '10:00', 60, 'Kantor proyek Kariango', ['irfan', 'wulan', 'syamsul']],
            ['Gudang Distribusi Kariango', 'rahmat', 'meeting', 'Rapat mingguan gudang', -6, '10:00', 60, 'Kantor proyek Kariango', ['irfan', 'wulan']],
            ['Sistem Pelacakan Armada', 'rahmat', 'meeting', 'Demo peta posisi armada', 7, '14:00', 60, 'Daring', ['irfan', 'wulan', 'syamsul']],
            ['Pelebaran Jalan Akses Pelabuhan', 'andi', 'meeting', 'Koordinasi pemindahan pipa', 2, '13:30', 90, 'Lokasi KM 1,8', ['asrul', 'mira', 'hasnah']],
            ['Pabrik Campuran Aspal Maros', 'suriani', 'event', 'Kunjungan lapangan pabrik', 4, '08:30', 180, 'Maros', ['jufri', 'amir']],
            ['Aplikasi Booking Servis', 'dedi', 'meeting', 'Tinjauan layar pemesanan', 0, '15:00', 60, 'Daring', ['lina', 'fitriani']],
        ];
        foreach ($events as [$project, $creator, $type, $title, $offset, $time, $minutes, $location, $attendees]) {
            $start = $day($offset)->setTimeFromTimeString($time);
            CalendarEvent::create([
                'project_id' => $project ? $projects[$project]->id : null, 'created_by' => $people[$creator],
                'type' => $type, 'title' => $title, 'location' => $location,
                'starts_at' => $start, 'ends_at' => $start->copy()->addMinutes($minutes),
            ])->attendees()->attach(collect($attendees)->push($creator)->map(fn ($key) => $people[$key]));
        }
    }
}
