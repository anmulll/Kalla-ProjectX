<?php

namespace App\Support;

use App\Enums\ApprovalStatus;
use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\BudgetItem;
use App\Models\CalendarEvent;
use App\Models\Expense;
use App\Models\Notice;
use App\Models\Project;
use App\Models\Task;
use App\Models\TaskFile;
use App\Models\TaskLog;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Data contoh untuk demo. Nama unit bisnis asli, sedangkan proyek, orang, dan angkanya fiktif.
 * Semua tanggal dihitung dari hari ini, jadi selalu ada proyek yang terlambat saat demo.
 */
class DemoData
{
    /** Satu akun per peran untuk alur demo, semuanya terlibat di proyek Sistem Gudang Terpadu. */
    public const QUICK_LOGIN = ['anwar@projectx.test', 'rahmat@projectx.test', 'irfan@projectx.test', 'syamsul@projectx.test'];

    /** Contoh staf yang juga mengelola akun. */
    private const ACCOUNT_MANAGER = 'rendi';

    /** Nama dan sektor mengikuti bagan grup di kalla.co.id, ditambah Departemen ICT. */
    private const UNITS = [
        'toyota' => ['Kalla Toyota', 'Otomotif'],
        'kars' => ['Kalla Kars', 'Otomotif'],
        'otoxpert' => ['OtoXpert', 'Otomotif'],
        'logistik' => ['Bumi Logistik Utama', 'Transportasi & Logistik'],
        'transport' => ['Kalla Transport', 'Transportasi & Logistik'],
        'lines' => ['Kalla Lines', 'Transportasi & Logistik'],
        'karsa' => ['Bumi Karsa', 'Konstruksi'],
        'aspal' => ['Kalla Aspal', 'Konstruksi'],
        'beton' => ['Kalla Beton', 'Konstruksi'],
        'properti' => ['Kalla Inti Karsa', 'Properti'],
        'baruga' => ['Bukit Baruga', 'Properti'],
        'persada' => ['Inti Karsa Persada', 'Hospitality'],
        'mineral' => ['Bumi Mineral Sulawesi', 'Mineral'],
        'energi' => ['Malea Energi', 'Energi'],
        'poso' => ['Poso Energy', 'Energi'],
        'mamuju' => ['Mamuju Energy', 'Energi'],
        'kerinci' => ['Kerinci Merangin Hidro', 'Energi'],
        'athirah' => ['Sekolah Islam Athirah', 'Pendidikan'],
        'institute' => ['Kalla Institute', 'Pendidikan'],
        'yayasan' => ['Yayasan Hadji Kalla', 'Sosial'],
        'ict' => ['Departemen ICT', 'Korporat'],
    ];

    /** Orang ICT tidak punya unit. Unit hanya untuk wakil unit pengguna. */
    private const PEOPLE = [
        'anwar' => ['Anwar Sadikin', Role::KepalaIct, null],
        'rahmat' => ['Rahmat Hidayat', Role::Manajer, null],
        'fikri' => ['Fikri Alamsyah', Role::Manajer, null],
        'dian' => ['Dian Safitri', Role::Manajer, null],
        'dedi' => ['Dedi Kurniawan', Role::Manajer, null],
        'nadia' => ['Nadia Rusdi', Role::Manajer, null],
        'irfan' => ['Irfan Maulana', Role::Anggota, null],
        'wulan' => ['Wulan Sari', Role::Anggota, null],
        'rendi' => ['Rendi Gunawan', Role::Anggota, null],
        'sinta' => ['Sinta Maulida', Role::Anggota, null],
        'yoga' => ['Yoga Permana', Role::Anggota, null],
        'lina' => ['Lina Marlina', Role::Anggota, null],
        'bayu' => ['Bayu Pratama', Role::Anggota, null],
        'hendra' => ['Hendra Wijaya', Role::Anggota, null],
        'farid' => ['Farid Anwar', Role::Anggota, null],
        'rizky' => ['Rizky Aditya', Role::Anggota, null],
        'syamsul' => ['Syamsul Bahri', Role::Pengguna, 'logistik'],
        'fitriani' => ['Fitriani Saleh', Role::Pengguna, 'toyota'],
        'haris' => ['Haris Munandar', Role::Pengguna, 'kars'],
        'zainal' => ['Zainal Mappiasse', Role::Pengguna, 'lines'],
        'hasnah' => ['Hasnah Daeng', Role::Pengguna, 'karsa'],
        'sudirman' => ['Sudirman Rauf', Role::Pengguna, 'beton'],
        'yusran' => ['Yusran Halim', Role::Pengguna, 'properti'],
        'mulyadi' => ['Mulyadi Karim', Role::Pengguna, 'baruga'],
        'hamzah' => ['Hamzah Tadjuddin', Role::Pengguna, 'poso'],
        'rosmini' => ['Rosmini Hafid', Role::Pengguna, 'athirah'],
        'muhlis' => ['Muhlis Abbas', Role::Pengguna, 'institute'],
    ];

    /**
     * nama => [unit pengguna, manajer, status, mulai, tenggat, anggaran juta, realisasi juta, deskripsi, tugas]. Unit null: semua unit.
     * Tugas: [tahap, judul, orang, mulai, tenggat, status, alasan]. Angka mulai dan tenggat = selisih hari dari hari ini.
     */
    private const PROJECTS = [
        'Sistem Gudang Terpadu' => ['logistik', 'rahmat', 'berjalan', -120, 35, 1850, 1190, 'Penerimaan, stok, dan pengiriman barang di tiga gudang dalam satu sistem.', [
            ['Analisis', 'Wawancara kebutuhan gudang', 'wulan', -120, -106, 'selesai'],
            ['Analisis', 'Daftar kebutuhan disepakati', 'rahmat', -108, -80, 'selesai'],
            ['Pengembangan', 'Penerimaan dan stok barang', 'irfan', -80, -48, 'selesai'],
            ['Pengembangan', 'Sambungan ke pemindai barcode', 'irfan', -47, -12, 'terhambat', 'Pemindai barcode tertahan di pengiriman, pemasok baru bisa mengirim minggu depan.'],
            ['Pengembangan', 'Surat jalan dan pengiriman', 'irfan', -10, 8, 'belum'],
            ['Uji coba', 'Pemasangan perangkat di tiga gudang', 'wulan', 4, 20, 'belum'],
            ['Uji coba', 'Uji coba di gudang Kariango', 'irfan', 14, 28, 'belum'],
            ['Peluncuran', 'Pelatihan petugas dan serah terima', 'rahmat', 27, 35, 'belum'],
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
        'Aplikasi Booking Servis' => ['toyota', 'dedi', 'berjalan', -50, 60, 640, 280, 'Pelanggan memesan jadwal servis dari ponsel.', [
            ['Analisis', 'Riset alur bengkel', 'lina', -50, -40, 'selesai'],
            ['Desain', 'Desain layar pemesanan', 'lina', -39, -24, 'selesai'],
            ['Pengembangan', 'Jadwal dan kapasitas bengkel', 'dedi', -23, 5, 'berjalan'],
            ['Pengembangan', 'Pemesanan dari ponsel', 'lina', -10, 16, 'berjalan'],
            ['Pengembangan', 'Pengingat servis', 'lina', 12, 30, 'belum'],
            ['Uji coba', 'Uji coba di satu bengkel', 'dedi', 31, 48, 'belum'],
            ['Peluncuran', 'Peluncuran ke semua bengkel', 'dedi', 49, 60, 'belum'],
        ]],
        'Layar Informasi Ruang Pamer' => ['kars', 'nadia', 'berjalan', -70, 22, 420, 453, 'Harga dan stok kendaraan terbaru di layar enam ruang pamer.', [
            ['Desain', 'Rancangan isi layar', 'lina', -70, -52, 'selesai'],
            ['Pengadaan', 'Pembelian layar dan pemutar', 'nadia', -51, -40, 'selesai'],
            ['Pemasangan', 'Pemasangan di enam ruang pamer', 'bayu', -39, -14, 'selesai'],
            ['Pemasangan', 'Sambungan ke data stok', 'bayu', -20, 4, 'berjalan'],
            ['Uji coba', 'Uji tampilan harga dan stok', 'lina', 1, 14, 'belum'],
            ['Peluncuran', 'Pelatihan petugas ruang pamer', 'nadia', 15, 22, 'belum'],
        ]],
        'Laporan Lapangan Digital' => ['karsa', 'dedi', 'berjalan', -28, 62, 460, 150, 'Laporan harian proyek konstruksi diisi mandor dari ponsel.', [
            ['Analisis', 'Pemetaan formulir lapangan', 'sinta', -28, -18, 'selesai'],
            ['Pengembangan', 'Formulir harian di ponsel', 'yoga', -17, 8, 'berjalan'],
            ['Pengembangan', 'Pengiriman saat tanpa sinyal', 'yoga', -6, 14, 'terhambat', 'Contoh laporan lama dari Bumi Karsa belum lengkap.'],
            ['Uji coba', 'Uji coba di satu proyek jalan', 'sinta', 15, 38, 'belum'],
            ['Peluncuran', 'Pelatihan mandor', 'dedi', 39, 62, 'belum'],
        ]],
        'Penjadwalan Kapal Terpadu' => ['lines', 'nadia', 'berjalan', -30, 60, 540, 150, 'Jadwal kapal, muatan, dan bongkar muat dalam satu tampilan.', [
            ['Analisis', 'Pemetaan alur bongkar muat', 'hendra', -30, -16, 'selesai'],
            ['Pengembangan', 'Papan jadwal kapal', 'hendra', -15, 14, 'berjalan'],
            ['Pengembangan', 'Laporan muatan harian', 'nadia', 10, 34, 'belum'],
            ['Uji coba', 'Uji coba satu rute', 'hendra', 35, 48, 'belum'],
            ['Peluncuran', 'Pemakaian di semua rute', 'nadia', 49, 60, 'belum'],
        ]],
        'Pemantauan Debit Air Otomatis' => ['poso', 'fikri', 'berjalan', -45, 45, 1450, 720, 'Sensor debit di lima titik sungai yang terkirim ke ruang kendali.', [
            ['Persiapan', 'Penentuan titik sensor', 'farid', -45, -32, 'selesai'],
            ['Pengadaan', 'Pembelian sensor', 'fikri', -31, -12, 'selesai'],
            ['Instalasi', 'Pemasangan lima sensor', 'farid', -11, 12, 'berjalan'],
            ['Instalasi', 'Sambungan ke ruang kendali', 'farid', 13, 30, 'belum'],
            ['Serah terima', 'Kalibrasi', 'fikri', 31, 45, 'belum'],
        ]],
        'Sistem Akademik Kampus' => ['institute', 'dian', 'berjalan', -33, 66, 720, 190, 'Rencana studi, nilai, dan kehadiran mahasiswa dalam satu sistem.', [
            ['Analisis', 'Wawancara dosen dan mahasiswa', 'rizky', -33, -20, 'selesai'],
            ['Pengembangan', 'Rencana studi daring', 'rizky', -19, 15, 'berjalan'],
            ['Pengembangan', 'Nilai dan kehadiran', 'rizky', 16, 42, 'belum'],
            ['Uji coba', 'Uji coba satu program studi', 'dian', 43, 56, 'belum'],
            ['Peluncuran', 'Peluncuran semester baru', 'dian', 57, 66, 'belum'],
        ]],
        'Penerimaan Siswa Baru Daring' => ['athirah', 'dian', 'persiapan', 3, 95, 380, 0, 'Pendaftaran, berkas, dan pengumuman siswa baru tanpa datang ke sekolah.', [
            ['Analisis', 'Pemetaan alur pendaftaran', 'sinta', 3, 16, 'belum'],
            ['Pengembangan', 'Formulir dan unggah berkas', 'rizky', 17, 48, 'belum'],
            ['Uji coba', 'Uji coba bersama panitia', 'sinta', 49, 74, 'belum'],
            ['Peluncuran', 'Pembukaan pendaftaran', 'dian', 75, 95, 'belum'],
        ]],
        'Pembaruan Jaringan Kantor Cabang' => [null, 'fikri', 'berjalan', -65, 55, 2100, 1240, 'Penggantian perangkat jaringan di 18 kantor cabang semua unit.', [
            ['Persiapan', 'Survei jaringan 18 cabang', 'rendi', -65, -45, 'selesai'],
            ['Pengadaan', 'Pembelian perangkat jaringan', 'fikri', -44, -18, 'selesai'],
            ['Pemasangan', 'Pemasangan di cabang Makassar', 'rendi', -17, -7, 'berjalan'],
            ['Pemasangan', 'Pemasangan di cabang luar kota', 'yoga', -4, 32, 'berjalan'],
            ['Serah terima', 'Uji beban dan serah terima', 'fikri', 33, 55, 'belum'],
        ]],
        'Portal Layanan Karyawan' => [null, 'dian', 'berjalan', -40, 75, 680, 240, 'Satu pintu untuk cuti, klaim, dan permintaan bantuan ICT dari semua unit.', [
            ['Analisis', 'Pemetaan layanan SDM tiap unit', 'sinta', -40, -26, 'selesai'],
            ['Desain', 'Desain layar portal', 'sinta', -25, -8, 'selesai'],
            ['Pengembangan', 'Masuk dengan akun perusahaan', 'yoga', -7, 10, 'berjalan'],
            ['Pengembangan', 'Pengajuan cuti dan klaim', 'sinta', -3, 30, 'berjalan'],
            ['Uji coba', 'Uji coba bersama Kalla Toyota', 'lina', 31, 52, 'belum'],
            ['Peluncuran', 'Peluncuran bertahap ke semua unit', 'dian', 53, 75, 'belum'],
        ]],
        'Penguatan Keamanan Email' => [null, 'dian', 'selesai', -150, -20, 320, 298, 'Verifikasi dua langkah dan penyaring email palsu untuk semua akun.', [
            ['Persiapan', 'Pendataan akun aktif', 'sinta', -150, -125, 'selesai'],
            ['Penerapan', 'Verifikasi dua langkah', 'yoga', -124, -70, 'selesai'],
            ['Penerapan', 'Penyaring email palsu', 'yoga', -69, -40, 'selesai'],
            ['Serah terima', 'Pelatihan pengguna', 'dian', -39, -20, 'selesai'],
        ]],
        'Situs Penjualan Bukit Baruga' => ['baruga', 'nadia', 'selesai', -210, -30, 290, 281, 'Katalog rumah dan pemesanan kunjungan untuk calon pembeli.', [
            ['Desain', 'Desain halaman rumah', 'lina', -210, -180, 'selesai'],
            ['Pengembangan', 'Pembuatan situs', 'bayu', -179, -95, 'selesai'],
            ['Uji coba', 'Pengisian data rumah', 'lina', -94, -60, 'selesai'],
            ['Peluncuran', 'Peluncuran dan pelatihan admin', 'nadia', -59, -30, 'selesai'],
        ]],
        'Kartu Akses Gedung' => ['properti', 'fikri', 'ditunda', -45, 100, 540, 110, 'Satu kartu untuk pintu, lift, dan parkir gedung kantor.', [
            ['Persiapan', 'Pendataan pintu dan pemegang kartu', 'rendi', -45, -25, 'selesai'],
            ['Pemasangan', 'Pemasangan pembaca kartu', 'rendi', 10, 60, 'belum'],
            ['Serah terima', 'Pembagian kartu', 'fikri', 61, 100, 'belum'],
        ]],
        'Pusat Data Cadangan' => [null, 'fikri', 'diajukan', 30, 210, 5400, 0, 'Salinan sistem utama di lokasi kedua agar layanan tetap jalan saat terjadi gangguan.', []],
        'Pelacakan Produksi Beton' => ['beton', 'dedi', 'diajukan', 21, 140, 620, 0, 'Status setiap pesanan beton dari pencetakan sampai pengiriman.', []],
        'Aplikasi Absensi Lapangan' => ['aspal', 'rahmat', 'ditolak', 14, 100, 350, 0, 'Absensi pekerja lapangan dengan lokasi dan foto.', []],
    ];

    /** Peran anggota di tiap proyek. Manajer tidak perlu ditulis. */
    private const DUTIES = [
        'Sistem Gudang Terpadu' => ['wulan' => 'Analis kebutuhan', 'irfan' => 'Pengembang sistem'],
        'Sistem Pelacakan Armada' => ['wulan' => 'Analis kebutuhan', 'irfan' => 'Pengembang sistem'],
        'Aplikasi Booking Servis' => ['lina' => 'Desainer aplikasi'],
        'Layar Informasi Ruang Pamer' => ['lina' => 'Desainer tampilan', 'bayu' => 'Teknisi perangkat'],
        'Laporan Lapangan Digital' => ['sinta' => 'Analis kebutuhan', 'yoga' => 'Pengembang'],
        'Penjadwalan Kapal Terpadu' => ['hendra' => 'Analis dan pengembang'],
        'Pemantauan Debit Air Otomatis' => ['farid' => 'Teknisi sensor'],
        'Sistem Akademik Kampus' => ['rizky' => 'Pengembang'],
        'Penerimaan Siswa Baru Daring' => ['sinta' => 'Analis kebutuhan', 'rizky' => 'Pengembang'],
        'Pembaruan Jaringan Kantor Cabang' => ['rendi' => 'Teknisi jaringan', 'yoga' => 'Teknisi jaringan'],
        'Portal Layanan Karyawan' => ['sinta' => 'Analis dan desainer', 'yoga' => 'Pengembang', 'lina' => 'Penguji'],
        'Penguatan Keamanan Email' => ['sinta' => 'Administrasi akun', 'yoga' => 'Teknisi keamanan'],
        'Situs Penjualan Bukit Baruga' => ['lina' => 'Desainer situs', 'bayu' => 'Pengembang'],
        'Kartu Akses Gedung' => ['rendi' => 'Teknisi perangkat'],
    ];

    /** Tugas yang didahulukan. */
    private const URGENT = ['Pemasangan GPS di 20 truk', 'Surat jalan dan pengiriman', 'Pemasangan lima sensor', 'Pemesanan dari ponsel', 'Sambungan ke data stok'];

    private const STEPS = ['Siapkan bahan dan kebutuhannya', 'Kerjakan dan periksa sendiri', 'Uji bersama yang memakai', 'Tulis hasil dan unggah bukti'];

    /** judul tugas => deskripsi, untuk proyek yang dipakai di alur demo. */
    private const DESCRIPTIONS = [
        'Wawancara kebutuhan gudang' => "Catat cara kerja petugas di tiga gudang sebagai dasar rancangan.\n\nHasil yang diharapkan: alur kerja setiap gudang.",
        'Daftar kebutuhan disepakati' => "Susun daftar kebutuhan dan sepakati dengan Bumi Logistik Utama.\n\nHasil yang diharapkan: daftar kebutuhan yang sudah ditandatangani.",
        'Penerimaan dan stok barang' => "Catat barang masuk dan hitung stok setiap gudang.\n\nHasil yang diharapkan: layar penerimaan dan stok yang sudah diuji.",
        'Sambungan ke pemindai barcode' => "Sambungkan pemindai barcode supaya barang tidak dicatat dengan tangan.\n\nHasil yang diharapkan: rekaman pemindaian dan catatan uji baca label.",
        'Surat jalan dan pengiriman' => "Buat surat jalan dari stok yang sudah dipindai.\n\nHasil yang diharapkan: contoh surat jalan dan catatan uji.",
        'Pemasangan perangkat di tiga gudang' => "Pasang pemindai, printer label, dan jaringan di setiap gudang.\n\nHasil yang diharapkan: foto dan hasil uji perangkat.",
        'Uji coba di gudang Kariango' => "Jalankan sistem bersama petugas gudang Kariango selama dua minggu.\n\nHasil yang diharapkan: daftar temuan dan perbaikannya.",
        'Pelatihan petugas dan serah terima' => "Latih petugas setiap gudang, lalu serahkan sistemnya.\n\nHasil yang diharapkan: berita acara serah terima yang ditandatangani.",
        'Pemasangan GPS di 20 truk' => "Pasang dan uji perangkat GPS di 20 truk pertama.\n\nHasil yang diharapkan: daftar truk beserta foto perangkat yang terpasang.",
        'Peta posisi armada' => "Tampilkan posisi semua truk di satu peta.\n\nHasil yang diharapkan: tangkapan layar peta dengan data truk yang sudah terpasang GPS.",
    ];

    /** Alamat email semua akun contoh, yang bisa dimasuki tanpa kata sandi saat mode demo. */
    public static function emails(): array
    {
        return array_map(fn (string $key) => "$key@projectx.test", array_keys(self::PEOPLE));
    }

    public static function seed(): void
    {
        DB::transaction(function () {
            self::accounts(renew: true);

            // Mengisi ulang akun, misalnya untuk mengganti kata sandi, tidak boleh menggandakan proyek.
            if (! Project::exists()) {
                self::fill();
            }
        });
    }

    /** Unit dan akun contoh ke keadaan awalnya. renew: kata sandinya ikut diganti. */
    private static function accounts(bool $renew): void
    {
        $units = [];
        foreach (self::UNITS as $key => [$name, $sector]) {
            $units[$key] = Unit::updateOrCreate(['name' => $name], ['sector' => $sector])->id;
        }

        $password = Hash::make(config('projectx.demo_password') ?: Str::random(40));
        foreach (self::PEOPLE as $key => [$name, $role, $unit]) {
            $user = User::firstOrNew(['email' => "$key@projectx.test"]);
            $user->forceFill([
                'name' => $name, 'role' => $role, 'unit_id' => $unit ? $units[$unit] : null,
                'manages_accounts' => $key === self::ACCOUNT_MANAGER, 'must_change_password' => false, 'disabled_at' => null,
                'password' => $renew || ! $user->exists ? $password : $user->password,
            ])->save();
        }
    }

    /** Mengembalikan proyek, kalender, dan akun contoh. Kata sandi dan akun yang ditambahkan tidak disentuh, jadi presenter tetap masuk. */
    public static function reset(): void
    {
        $oldFiles = [...Storage::directories('bukti'), ...Storage::directories('dokumen')];
        DB::transaction(function () {
            Notice::query()->delete();
            CalendarEvent::query()->delete();
            Project::query()->delete();
            // Orang yang tidak lagi menjadi contoh. Akun yang ditambahkan sendiri memakai alamat lain.
            User::where('email', 'like', '%@projectx.test')->whereNotIn('email', self::emails())->delete();
            self::accounts(renew: false);
            self::fill();
        });
        // Setelah transaksi, supaya berkas tidak hilang bila pengisian gagal.
        array_map(Storage::deleteDirectory(...), $oldFiles);
    }

    private static function fill(): void
    {
        $units = Unit::pluck('id', 'name');
        $people = User::whereIn('email', self::emails())->get()->keyBy(fn (User $u) => Str::before($u->email, '@'))->map->id;
        $day = fn (int $offset) => today()->addDays($offset);
        $projects = [];

        foreach (self::PROJECTS as $name => [$unit, $manager, $status, $start, $end, $budget, $spent, $description, $tasks]) {
            $project = $projects[$name] = Project::create([
                'name' => $name, 'description' => $description,
                'unit_id' => $unit ? $units[self::UNITS[$unit][0]] : null, 'manager_id' => $people[$manager], 'status' => $status,
                'start_date' => $day($start), 'end_date' => $day($end),
                'budget' => $budget * 1_000_000, 'spent' => $spent * 1_000_000,
            ]);
            $project->members()->attach(collect($tasks)->pluck(2)->push($manager)->unique()
                ->mapWithKeys(fn ($key) => [$people[$key] => ['duty' => self::DUTIES[$name][$key] ?? null]]));
            foreach ($tasks as $task) {
                $project->tasks()->create([
                    'phase' => $task[0], 'title' => $task[1], 'assignee_id' => $people[$task[2]],
                    'start_date' => $day($task[3]), 'due_date' => $day($task[4]),
                    'status' => TaskStatus::from($task[5]), 'blocked_reason' => $task[6] ?? null,
                    'priority' => $task[5] === 'terhambat' || in_array($task[1], self::URGENT, true) ? 'tinggi' : (crc32($task[1]) % 5 ? 'normal' : 'rendah'),
                ]);
            }
        }

        self::approvals($projects, $people, $day);
        self::conversation($projects, $people);
        self::events($projects, $people, $day);
        self::progressMeetings($projects);
        self::taskDetails();
        self::estimates();
        self::minutes($projects);
        self::dependencies($projects);
        self::costs($projects);
        History::rebuild();
        self::risks($projects, $people);
        self::recentChanges();
    }

    private static function approvals(array $projects, $people, callable $day): void
    {
        $add = fn (string $project, string $by, ApprovalType $type, ApprovalStatus $status, int $daysAgo, string $reason, array $more = []) => $projects[$project]->approvals()->forceCreate($more + [
            'requested_by' => $people[$by], 'type' => $type, 'status' => $status, 'reason' => $reason, 'created_at' => now()->subDays($daysAgo),
        ]);
        $decided = fn (int $daysAgo, ?string $note = null) => ['decided_by' => $people['anwar'], 'decided_at' => now()->subDays($daysAgo), 'note' => $note];

        $add('Aplikasi Absensi Lapangan', 'rahmat', ApprovalType::ProyekBaru, ApprovalStatus::Ditolak, 12, 'Kehadiran pekerja lapangan masih dicatat di kertas dan sering terlambat direkap.',
            ['new_value' => $projects['Aplikasi Absensi Lapangan']->budget] + $decided(4, 'Bandingkan dulu dengan aplikasi absensi yang sudah dipakai kantor pusat.'));
        $add('Pembaruan Jaringan Kantor Cabang', 'fikri', ApprovalType::Jadwal, ApprovalStatus::Disetujui, 11, 'Perangkat untuk cabang luar kota tiba dua minggu lebih lambat.',
            ['old_value' => $day(41)->toDateString(), 'new_value' => $projects['Pembaruan Jaringan Kantor Cabang']->end_date->toDateString()] + $decided(9));
        $screen = $projects['Layar Informasi Ruang Pamer'];
        $add($screen->name, 'nadia', ApprovalType::Anggaran, ApprovalStatus::Ditolak, 8, 'Harga layar naik dan ada tambahan satu ruang pamer.',
            ['old_value' => $screen->budget, 'new_value' => 520_000_000] + $decided(6, 'Sertakan dulu perbandingan harga dari tiga pemasok.'));
        $add('Kartu Akses Gedung', 'fikri', ApprovalType::Status, ApprovalStatus::Disetujui, 5, 'Gedung sedang direnovasi, jadi pembaca kartu belum bisa dipasang.',
            ['old_value' => 'berjalan', 'new_value' => 'ditunda'] + $decided(3));

        // Menunggu keputusan Kepala ICT.
        $add('Pelacakan Produksi Beton', 'dedi', ApprovalType::ProyekBaru, ApprovalStatus::Menunggu, 4, 'Kalla Beton menjawab status pesanan lewat telepon karena datanya tersebar di beberapa buku.');
        $add($screen->name, 'nadia', ApprovalType::Anggaran, ApprovalStatus::Menunggu, 3, 'Harga layar naik dan ada tambahan satu ruang pamer. Angka ini memakai penawaran terendah dari tiga pemasok.',
            ['old_value' => $screen->budget, 'new_value' => 490_000_000]);
        $sensor = $projects['Pemantauan Debit Air Otomatis'];
        $add($sensor->name, 'fikri', ApprovalType::Anggaran, ApprovalStatus::Menunggu, 1, 'Dua titik sensor perlu tiang yang lebih tinggi dari rencana awal.',
            ['old_value' => $sensor->budget, 'new_value' => 1_560_000_000]);
        $add('Pusat Data Cadangan', 'fikri', ApprovalType::ProyekBaru, ApprovalStatus::Menunggu, 0, 'Semua unit bergantung pada satu lokasi server. Gangguan di sana menghentikan layanan seluruh grup.');
    }

    private static function conversation(array $projects, $people): void
    {
        $notes = [
            ['Pembaruan Jaringan Kantor Cabang', 'syamsul', 'Kapan jaringan di kantor Kariango diganti?', 'Dijadwalkan pekan depan, di luar jam kerja.'],
            ['Laporan Lapangan Digital', 'hasnah', 'Apakah mandor bisa mengirim foto dari lokasi?', 'Bisa. Foto ikut terkirim begitu ada sinyal.'],
            ['Layar Informasi Ruang Pamer', 'anwar', 'Realisasi sudah di atas anggaran. Apa rencana penutupannya?'],
            ['Aplikasi Booking Servis', 'fitriani', 'Layar pemesanannya mudah dipahami. Lanjutkan ke uji coba.'],
        ];
        foreach ($notes as $i => $note) {
            [$project, $author, $body] = $note;
            $reply = $note[3] ?? null;
            $projects[$project]->feedback()->forceCreate([
                'author_id' => $people[$author], 'body' => $body, 'created_at' => now()->subDays(5 - $i),
                'reply' => $reply, 'handled_by' => $reply ? $projects[$project]->manager_id : null, 'handled_at' => $reply ? now()->subDays(4 - $i) : null,
            ]);
        }

        foreach ($projects as $project) {
            $slug = Str::slug($project->name);
            $content = self::pdf(['Kerangka acuan kerja (data contoh)', '', "Proyek: $project->name", "Unit pengguna: {$project->unit->name}", "Manajer: {$project->manager->name}", "Jadwal: {$project->start_date->translatedFormat('j M Y')} sampai {$project->end_date->translatedFormat('j M Y')}", 'Anggaran: '.Present::rupiah($project->budget), '', ...explode("\n", wordwrap($project->description, 70))]);
            $path = "dokumen/$project->id/kerangka-acuan-kerja.pdf";
            Storage::put($path, $content);
            $project->documents()->createMany([
                ['added_by' => $project->manager_id, 'name' => 'Kerangka acuan kerja', 'kind' => 'Kontrak', 'path' => $path, 'mime' => 'application/pdf', 'size' => strlen($content)],
                ['added_by' => $project->manager_id, 'name' => 'Laporan bulan terakhir', 'kind' => 'Laporan', 'url' => "https://example.com/$slug/laporan"],
            ]);
        }
    }

    private static function events(array $projects, $people, callable $day): void
    {
        $events = [
            [null, 'anwar', 'meeting', 'Tinjauan proyek bulanan', 5, '09:00', 120, 'Ruang Rapat ICT', ['rahmat', 'fikri', 'dian', 'dedi', 'nadia']],
            [null, 'anwar', 'event', 'Pemeliharaan server utama', 12, '20:00', 240, 'Pusat Data', ['rendi', 'yoga']],
            ['Sistem Gudang Terpadu', 'rahmat', 'meeting', 'Rapat pengiriman pemindai barcode', 1, '10:00', 60, 'Daring', ['irfan', 'wulan', 'syamsul']],
            ['Sistem Gudang Terpadu', 'rahmat', 'meeting', 'Rapat mingguan sistem gudang', -6, '10:00', 60, 'Ruang Rapat ICT', ['irfan', 'wulan']],
            ['Sistem Pelacakan Armada', 'rahmat', 'meeting', 'Demo peta posisi armada', 7, '14:00', 60, 'Daring', ['irfan', 'wulan', 'syamsul']],
            ['Laporan Lapangan Digital', 'dedi', 'meeting', 'Pembahasan contoh laporan lama', 2, '13:30', 90, 'Kantor Bumi Karsa', ['sinta', 'yoga', 'hasnah']],
            ['Pemantauan Debit Air Otomatis', 'fikri', 'event', 'Pemasangan sensor ketiga', 4, '08:30', 180, 'Sungai Poso', ['farid', 'hamzah']],
            ['Pembaruan Jaringan Kantor Cabang', 'fikri', 'meeting', 'Rapat pemasangan jaringan cabang', 1, '13:00', 60, 'Daring', ['rendi', 'yoga', 'anwar']],
            ['Portal Layanan Karyawan', 'dian', 'meeting', 'Tinjauan desain portal karyawan', 6, '10:00', 90, 'Daring', ['sinta', 'yoga', 'lina', 'anwar']],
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

    /** Perkiraan jam dan checklist. Orang yang memegang banyak tugas sekaligus terlihat penuh, seperti di lapangan. */
    private static function estimates(): void
    {
        foreach (Task::orderBy('id')->get() as $task) {
            $days = max(1, (int) $task->start_date->diffInWeekdays($task->due_date->copy()->addDay()));
            $task->update(['hours' => $days * [2, 3, 4][crc32($task->title) % 3]]);
            $done = match ($task->status) {
                TaskStatus::Selesai => count(self::STEPS),
                TaskStatus::Belum => 0,
                default => 1 + $task->id % 2,
            };
            $task->items()->createMany(array_map(fn (string $text, int $i) => ['text' => $text, 'done' => $i < $done], self::STEPS, array_keys(self::STEPS)));
        }
    }

    /** Deskripsi, riwayat, bukti, dan dokumen tugas, disusun dari keadaan tugasnya. Tugas yang sudah punya riwayat dilewati. */
    public static function taskDetails(): void
    {
        foreach (Task::with(['project.documents', 'assignee'])->whereDoesntHave('logs')->get() as $task) {
            if (! $task->description && isset(self::DESCRIPTIONS[$task->title])) {
                $task->update(['description' => self::DESCRIPTIONS[$task->title]]);
            }
            $contract = $task->project->documents->firstWhere('name', 'Kerangka acuan kerja');
            if ($contract) {
                $task->documents()->syncWithoutDetaching([$contract->id]);
            }
            if ($task->status === TaskStatus::Belum) {
                continue;
            }

            $log = fn ($at, array $row) => TaskLog::forceCreate($row + ['task_id' => $task->id, 'user_id' => $task->assignee_id, 'created_at' => $at->min(now()), 'updated_at' => now()]);
            $start = $task->start_date->copy()->setTime(8, 0);
            $log($start, ['type' => 'status', 'status' => TaskStatus::Berjalan]);

            if ($task->status === TaskStatus::Berjalan && $task->id % 3) {
                $log(now()->subDays($task->id % 6)->setTime(16, 0)->max($start), ['type' => 'catatan', 'body' => 'Pekerjaan berjalan sesuai rencana, dilanjutkan pekan depan.']);
            }
            if ($task->status === TaskStatus::Terhambat) {
                $since = $start->copy()->addDays((int) ceil($start->diffInDays(now()) / 2));
                $log($since, ['type' => 'status', 'status' => TaskStatus::Terhambat, 'body' => $task->blocked_reason]);
                $task->update(['blocked_at' => $since->min(now())]);
                TaskLog::forceCreate(['task_id' => $task->id, 'user_id' => $task->project->manager_id, 'type' => 'catatan', 'body' => 'Tolong kabari di sini setiap ada perkembangan.', 'created_at' => $since->copy()->addHours(2)->min(now()), 'updated_at' => now()]);
            }
            if ($task->status === TaskStatus::Selesai) {
                // Ada yang selesai lebih cepat dan ada yang lebih lambat dari tenggatnya, seperti di lapangan.
                $end = $task->due_date->copy()->addDays([0, 4, -3, 7, -1][$task->id % 5])->max($task->start_date->copy()->addDay())->min(now()->subDay())->setTime(15, 0);
                $name = "Laporan hasil $task->title.pdf";
                $content = self::pdf(['Laporan hasil pekerjaan (data contoh)', '', "Proyek: {$task->project->name}", "Tugas: $task->title", "Tahap: $task->phase", "Penanggung jawab: {$task->assignee->name}", "Selesai: {$end->translatedFormat('j F Y')}"]);
                $path = $task->fileFolder().'/laporan-hasil.pdf';
                Storage::put($path, $content);
                TaskFile::forceCreate(['task_id' => $task->id, 'user_id' => $task->assignee_id, 'name' => $name, 'path' => $path, 'mime' => 'application/pdf', 'size' => strlen($content), 'created_at' => $end->min(now()), 'updated_at' => now()]);
                $log($end, ['type' => 'bukti', 'body' => $name]);
                $log($end->copy()->addMinutes(5), ['type' => 'status', 'status' => TaskStatus::Selesai]);
                // Hasil beberapa hari terakhir masih menunggu diperiksa manajer.
                if ($end->lt(today()->subDays(5)) || $task->assignee_id === $task->project->manager_id) {
                    $task->update(['checked_at' => $end->copy()->addDay()->min(now())]);
                }
            }
        }
    }

    /** PDF satu halaman berisi teks, cukup untuk contoh bukti. */
    private static function pdf(array $lines): string
    {
        $text = collect($lines)->map(fn (string $line) => '('.addcslashes(mb_convert_encoding($line, 'Windows-1252', 'UTF-8'), '()\\').') Tj T*')->implode("\n");
        $stream = "BT /F1 13 Tf 22 TL 64 760 Td\n$text\nET";
        $objects = [
            '<< /Type /Catalog /Pages 2 0 R >>',
            '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
            '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
            '<< /Length '.strlen($stream)." >>\nstream\n$stream\nendstream",
            '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
        ];
        $pdf = "%PDF-1.4\n";
        $index = "0000000000 65535 f \n";
        foreach ($objects as $i => $object) {
            $index .= sprintf("%010d 00000 n \n", strlen($pdf));
            $pdf .= ($i + 1)." 0 obj\n$object\nendobj\n";
        }

        return $pdf."xref\n0 6\n{$index}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n".strlen($pdf)."\n%%EOF";
    }

    /** Notulen meeting terakhir yang sudah lewat. Nilai setiap keputusan adalah tugas tindak lanjutnya, bila sudah dibuat. */
    private const MINUTES = [
        'Sistem Gudang Terpadu' => ['Pemindai barcode masih tertahan di pengiriman. Layar stok sudah siap, sehingga pengujian menunggu perangkat. Pemasok menjanjikan pengiriman minggu depan.', [
            'Kerjakan surat jalan dengan data contoh selama menunggu pemindai' => 'Surat jalan dan pengiriman',
            'Minta jadwal kirim tertulis dari pemasok' => null,
            'Cari pemindai pinjaman untuk satu gudang' => null,
        ]],
        'Laporan Lapangan Digital' => ['Contoh laporan lama belum lengkap, jadi pengiriman tanpa sinyal belum bisa diuji. Formulir harian tetap dikerjakan.', [
            'Selesaikan formulir harian lebih dulu' => 'Formulir harian di ponsel',
            'Tetapkan orang di Bumi Karsa yang mengirim contoh laporan' => null,
        ]],
        'Layar Informasi Ruang Pamer' => ['Harga layar dan tambahan satu ruang pamer melewati anggaran. Tambahan anggaran diajukan dengan tiga penawaran sebagai pembanding.', [
            'Uji tampilan harga setelah data stok tersambung' => 'Uji tampilan harga dan stok',
        ]],
    ];

    private static function minutes(array $projects): void
    {
        foreach (self::MINUTES as $name => [$minutes, $decisions]) {
            $project = $projects[$name];
            $meeting = $project->events()->where('type', 'meeting')->where('ends_at', '<', now())->latest('starts_at')->first();
            $meeting->update([
                'minutes' => $minutes, 'decisions' => implode("\n", array_keys($decisions)),
                'minutes_by' => $project->manager_id, 'minutes_at' => $meeting->ends_at->copy()->addMinutes(45)->min(now()),
            ]);
            foreach (array_filter($decisions) as $decision => $task) {
                $project->tasks()->where('title', $task)->update(['event_id' => $meeting->id, 'decision' => $decision]);
            }
        }
    }

    /** Tiap tugas menunggu tugas terakhir yang selesai sebelum ia dimulai. Tugas yang sudah berjalan tidak dibuat menunggu yang belum selesai. */
    private static function dependencies(array $projects): void
    {
        foreach ($projects as $project) {
            $tasks = $project->tasks()->orderBy('due_date')->get();
            foreach ($tasks as $task) {
                $before = $tasks->filter(fn (Task $t) => $t->id !== $task->id && $t->due_date->lte($task->start_date)
                    && ($t->status === TaskStatus::Selesai || $task->status === TaskStatus::Belum))->last();
                $task->dependencies()->attach($before);
            }
        }
        // Serah terima juga menunggu uji coba, sehingga pemindai yang terlambat terasa sampai ke tenggat proyek.
        $task = fn (string $title) => $projects['Sistem Gudang Terpadu']->tasks()->firstWhere('title', $title);
        $task('Pelatihan petugas dan serah terima')->dependencies()->attach($task('Uji coba di gudang Kariango'));
    }

    /** Bagian tiap kategori dari anggaran, dalam persen. Sisa pembulatannya masuk kategori terakhir. */
    private const COST_PLAN = ['Tenaga kerja' => 42, 'Jasa dan vendor' => 28, 'Peralatan' => 20, 'Operasional' => 10];

    /** [kategori, keterangan, bagian dari realisasi, letak di antara awal proyek dan pengeluaran terakhir]. */
    private const COSTS = [
        ['Operasional', 'Rapat kerja dan perjalanan survei', 4, 0.08], ['Tenaga kerja', 'Tim pelaksana bulan 1', 15, 0.3], ['Peralatan', 'Pembelian perangkat', 24, 0.42],
        ['Jasa dan vendor', 'Lisensi dan langganan layanan', 14, 0.55], ['Tenaga kerja', 'Tim pelaksana bulan 2', 18, 0.7], ['Jasa dan vendor', 'Jasa pemasangan', 10, 0.85],
        ['Operasional', 'Operasional tim', 4, 0.93], ['Tenaga kerja', 'Tim pelaksana bulan ini', 11, 1],
    ];

    /** Rincian anggaran dan pengeluaran. Jumlah pengeluarannya selalu sama dengan realisasi proyek. */
    private static function costs(array $projects): void
    {
        foreach (array_values($projects) as $i => $project) {
            if (! $project->spent) {
                continue;
            }
            $stamp = ['project_id' => $project->id, 'updated_at' => now()];
            $split = function (int $total, array $shares): array {
                $parts = array_map(fn (int $share) => intdiv($total * $share, 100_000_000) * 1_000_000, $shares);
                $parts[array_key_last($parts)] += $total - array_sum($parts);

                return $parts;
            };

            $plan = $split($project->budget, self::COST_PLAN);
            BudgetItem::insert(array_map(fn (string $category, int $amount) => $stamp + ['category' => $category, 'amount' => $amount, 'created_at' => $project->start_date], array_keys($plan), $plan));

            $last = $project->end_date->min(today()->subDays(1 + $i % 7));
            $days = (int) $project->start_date->diffInDays($last);
            $amounts = $split($project->spent, array_column(self::COSTS, 2));
            Expense::insert(array_map(function (array $cost, int $amount) use ($stamp, $project, $days, $i) {
                $day = $project->start_date->copy()->addDays((int) round($days * $cost[3]));

                return $stamp + ['user_id' => $project->manager_id, 'category' => $cost[0], 'note' => $cost[1], 'amount' => $amount, 'spent_on' => $day->toDateString(), 'created_at' => $day->setTime(16, 5 + $i)];
            }, self::COSTS, $amounts));
        }
    }

    /** proyek => [judul, kemungkinan, dampak, pemegang, status, penanganan]. Kemungkinan dan dampak: 1 rendah, 2 sedang, 3 tinggi. */
    private const RISKS = [
        'Sistem Gudang Terpadu' => [
            ['Pemindai barcode terlambat tiba', 3, 3, 'rahmat', 'terjadi', 'Minta jadwal kirim tertulis dan pinjam pemindai untuk satu gudang.'],
            ['Stok awal tidak sama dengan catatan', 2, 3, 'irfan', 'terbuka', 'Hitung ulang stok setiap gudang sebelum uji coba.'],
            ['Jaringan gudang sering terputus', 2, 2, 'wulan', 'terbuka', 'Pasang jaringan cadangan dan simpan data di perangkat sementara.'],
            ['Kebutuhan ketiga gudang berbeda', 1, 3, 'rahmat', 'ditutup', 'Daftar kebutuhan sudah disepakati bersama ketiga gudang.'],
        ],
        'Sistem Pelacakan Armada' => [['Sinyal hilang di rute pegunungan', 3, 2, 'irfan', 'terbuka', 'Pilih perangkat yang menyimpan data saat tidak ada sinyal.'], ['Pengemudi mencabut perangkat', 2, 2, 'wulan', 'terbuka', 'Pasang di tempat tertutup dan jelaskan tujuannya saat pelatihan.']],
        'Aplikasi Booking Servis' => [['Bengkel tetap mencatat di buku', 2, 3, 'dedi', 'terbuka', 'Dampingi bengkel pertama selama dua minggu.']],
        'Layar Informasi Ruang Pamer' => [['Harga layar naik', 3, 3, 'nadia', 'terjadi', 'Ajukan tambahan anggaran dengan penawaran terendah dari tiga pemasok.'], ['Data stok terlambat diperbarui', 2, 2, 'bayu', 'terbuka', 'Ambil data langsung dari sistem stok setiap jam.']],
        'Laporan Lapangan Digital' => [['Mandor tetap memakai kertas', 2, 3, 'dedi', 'terbuka', 'Libatkan tiga mandor sejak uji coba pertama.'], ['Ponsel lama tidak mendukung aplikasi', 2, 2, 'yoga', 'terbuka', 'Uji di tiga jenis ponsel yang paling banyak dipakai.']],
        'Kartu Akses Gedung' => [['Renovasi gedung lebih lama dari rencana', 2, 2, 'fikri', 'terbuka', 'Tinjau jadwal renovasi setiap bulan.']],
        'Penjadwalan Kapal Terpadu' => [['Data muatan terlambat diisi', 2, 2, 'hendra', 'terbuka', 'Sediakan pengisian dari ponsel di dermaga.']],
        'Pemantauan Debit Air Otomatis' => [['Sensor hanyut saat banjir', 2, 3, 'farid', 'terbuka', 'Pasang pelindung baja dan simpan satu sensor cadangan.']],
        'Sistem Akademik Kampus' => [['Nilai lama tidak bisa dipindahkan', 2, 3, 'rizky', 'terbuka', 'Uji pemindahan dengan satu angkatan lebih dulu.']],
        'Pembaruan Jaringan Kantor Cabang' => [['Layanan cabang terputus saat penggantian', 3, 2, 'rendi', 'terbuka', 'Pasang di luar jam layanan dan siapkan jaringan cadangan.'], ['Perangkat tertahan di pengiriman', 2, 2, 'fikri', 'terbuka', 'Kirim perangkat cabang jauh lebih dulu.']],
        'Portal Layanan Karyawan' => [['Data karyawan antarunit tidak seragam', 3, 2, 'sinta', 'terbuka', 'Samakan format data dengan SDM tiap unit sebelum uji coba.']],
    ];

    private static function risks(array $projects, $people): void
    {
        foreach (self::RISKS as $name => $risks) {
            $project = $projects[$name];
            foreach ($risks as $n => [$title, $likelihood, $impact, $owner, $status, $mitigation]) {
                $at = $project->start_date->copy()->addDays(3 + 4 * $n)->setTime(10, 15);
                $risk = $project->risks()->forceCreate(['title' => $title, 'likelihood' => $likelihood, 'impact' => $impact, 'owner_id' => $people[$owner], 'status' => $status, 'mitigation' => $mitigation, 'created_at' => $at]);
                $project->log($project->manager, 'risiko', "mencatat risiko $title", "{$risk->rating()}. Penanggung jawab {$risk->owner->name}", $at);
            }
        }
    }

    /** Kejadian beberapa hari terakhir: pengeluaran terbaru, undangan meeting, dan tugas yang segera dimulai. */
    private static function recentChanges(): void
    {
        foreach (Project::where('status', ProjectStatus::Berjalan)->with('manager')->get() as $project) {
            $expense = $project->expenses()->latest('spent_on')->first();
            $project->log($project->manager, 'anggaran', 'mencatat pengeluaran', $expense->summary(), $expense->created_at);
        }
        $at = now()->subDay()->setTime(14, 0);
        foreach (CalendarEvent::with(['project', 'creator', 'attendees'])->whereBetween('starts_at', [now(), today()->addDays(4)])->get() as $event) {
            $event->notify($event->attendees->modelKeys(), $event->creator, "Undangan $event->type: $event->title", null, $at);
        }
        foreach (Task::open()->with('project.manager')->where('status', TaskStatus::Belum)->whereBetween('start_date', [today(), today()->addDays(5)])->get() as $task) {
            Notice::send([$task->assignee_id], $task->project->manager, 'tugas', "Tugas baru: $task->title", "{$task->project->name}, tenggat {$task->due_date->translatedFormat('j M Y')}", $task->url(), $task->project, $at);
        }
    }

    /** Rapat rutin setiap proyek berjalan: satu yang sudah lewat dan satu yang akan datang, tersebar di dua minggu kerja. */
    private static function progressMeetings(array $projects): void
    {
        $running = collect($projects)->where('status', ProjectStatus::Berjalan)->values();
        foreach ($running as $i => $project) {
            foreach ([-1 - $i % 10, 3 + $i % 10] as $offset) {
                $start = today()->addWeekdays($offset)->setTime(9 + $i % 3, 0);
                CalendarEvent::create([
                    'project_id' => $project->id, 'created_by' => $project->manager_id, 'type' => 'meeting',
                    'title' => "Rapat progres $project->name", 'location' => 'Daring', 'starts_at' => $start, 'ends_at' => $start->copy()->addHour(),
                ])->attendees()->attach($project->members()->pluck('users.id'));
            }
        }
    }
}
