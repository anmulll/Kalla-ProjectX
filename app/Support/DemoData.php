<?php

namespace App\Support;

use App\Enums\ApprovalStatus;
use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\CalendarEvent;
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
    /** Satu akun per peran untuk alur demo, semuanya terlibat di proyek Gudang Distribusi Kariango. */
    public const QUICK_LOGIN = [
        'nurhayati@projectx.test', 'syamsul@projectx.test', 'rahmat@projectx.test', 'irfan@projectx.test', 'ridwan@projectx.test',
    ];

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

    private const PEOPLE = [
        'nurhayati' => ['Nurhayati Latief', Role::Direksi, null],
        'ridwan' => ['Ridwan Baso', Role::Pemantau, null],
        'syamsul' => ['Syamsul Bahri', Role::KepalaUnit, 'logistik'],
        'hasnah' => ['Hasnah Daeng', Role::KepalaUnit, 'karsa'],
        'amir' => ['Amir Patunru', Role::KepalaUnit, 'aspal'],
        'fitriani' => ['Fitriani Saleh', Role::KepalaUnit, 'toyota'],
        'yusran' => ['Yusran Halim', Role::KepalaUnit, 'properti'],
        'marwah' => ['Marwah Idrus', Role::KepalaUnit, 'energi'],
        'rahmat' => ['Rahmat Hidayat', Role::Manajer, 'logistik'],
        'andi' => ['Andi Tenri', Role::Manajer, 'karsa'],
        'suriani' => ['Suriani Mappa', Role::Manajer, 'aspal'],
        'dedi' => ['Dedi Kurniawan', Role::Manajer, 'toyota'],
        'nadia' => ['Nadia Rusdi', Role::Manajer, 'properti'],
        'taufik' => ['Taufik Hamid', Role::Manajer, 'energi'],
        'irfan' => ['Irfan Maulana', Role::Anggota, 'logistik'],
        'wulan' => ['Wulan Sari', Role::Anggota, 'logistik'],
        'asrul' => ['Asrul Nasir', Role::Anggota, 'karsa'],
        'mira' => ['Mira Anggraini', Role::Anggota, 'karsa'],
        'jufri' => ['Jufri Rahman', Role::Anggota, 'aspal'],
        'lina' => ['Lina Marlina', Role::Anggota, 'toyota'],
        'bayu' => ['Bayu Pratama', Role::Anggota, 'properti'],
        'salma' => ['Salma Idris', Role::Anggota, 'energi'],
        'haris' => ['Haris Munandar', Role::KepalaUnit, 'kars'],
        'vina' => ['Vina Oktaviani', Role::Manajer, 'kars'],
        'reza' => ['Reza Firmansyah', Role::Anggota, 'kars'],
        'ilham' => ['Ilham Syahputra', Role::KepalaUnit, 'otoxpert'],
        'sari' => ['Sari Rahmawati', Role::Manajer, 'otoxpert'],
        'dani' => ['Dani Saputra', Role::Anggota, 'otoxpert'],
        'basri' => ['Basri Mustafa', Role::KepalaUnit, 'transport'],
        'ratna' => ['Ratna Dewi', Role::Manajer, 'transport'],
        'fajar' => ['Fajar Nugroho', Role::Anggota, 'transport'],
        'zainal' => ['Zainal Mappiasse', Role::KepalaUnit, 'lines'],
        'nurul' => ['Nurul Hikmah', Role::Manajer, 'lines'],
        'hendra' => ['Hendra Wijaya', Role::Anggota, 'lines'],
        'sudirman' => ['Sudirman Rauf', Role::KepalaUnit, 'beton'],
        'indah' => ['Indah Puspita', Role::Manajer, 'beton'],
        'akbar' => ['Akbar Ramadhan', Role::Anggota, 'beton'],
        'mulyadi' => ['Mulyadi Karim', Role::KepalaUnit, 'baruga'],
        'citra' => ['Citra Lestari', Role::Manajer, 'baruga'],
        'yusuf' => ['Yusuf Hakim', Role::Anggota, 'baruga'],
        'darmawati' => ['Darmawati Yunus', Role::KepalaUnit, 'persada'],
        'galih' => ['Galih Prasetyo', Role::Manajer, 'persada'],
        'putri' => ['Putri Amelia', Role::Anggota, 'persada'],
        'burhan' => ['Burhan Lantara', Role::KepalaUnit, 'mineral'],
        'rina' => ['Rina Kartika', Role::Manajer, 'mineral'],
        'arman' => ['Arman Jaya', Role::Anggota, 'mineral'],
        'hamzah' => ['Hamzah Tadjuddin', Role::KepalaUnit, 'poso'],
        'yuni' => ['Yuni Astuti', Role::Manajer, 'poso'],
        'farid' => ['Farid Anwar', Role::Anggota, 'poso'],
        'salmiah' => ['Salmiah Arsyad', Role::KepalaUnit, 'mamuju'],
        'edi' => ['Edi Santoso', Role::Manajer, 'mamuju'],
        'nisa' => ['Nisa Fadilah', Role::Anggota, 'mamuju'],
        'irwan' => ['Irwan Siregar', Role::KepalaUnit, 'kerinci'],
        'dewi' => ['Dewi Anggreni', Role::Manajer, 'kerinci'],
        'bagus' => ['Bagus Setiawan', Role::Anggota, 'kerinci'],
        'rosmini' => ['Rosmini Hafid', Role::KepalaUnit, 'athirah'],
        'fauzan' => ['Ahmad Fauzan', Role::Manajer, 'athirah'],
        'laila' => ['Laila Nurdin', Role::Anggota, 'athirah'],
        'muhlis' => ['Muhlis Abbas', Role::KepalaUnit, 'institute'],
        'tiara' => ['Tiara Maharani', Role::Manajer, 'institute'],
        'rizky' => ['Rizky Aditya', Role::Anggota, 'institute'],
        'khadijah' => ['Khadijah Rahim', Role::KepalaUnit, 'yayasan'],
        'iqbal' => ['Iqbal Tanjung', Role::Manajer, 'yayasan'],
        'wahyuni' => ['Wahyuni Ramli', Role::Anggota, 'yayasan'],
        'anwar' => ['Anwar Sadikin', Role::KepalaUnit, 'ict'],
        'fikri' => ['Fikri Alamsyah', Role::Manajer, 'ict'],
        'dian' => ['Dian Safitri', Role::Manajer, 'ict'],
        'rendi' => ['Rendi Gunawan', Role::Anggota, 'ict'],
        'sinta' => ['Sinta Maulida', Role::Anggota, 'ict'],
        'yoga' => ['Yoga Permana', Role::Anggota, 'ict'],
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
        'Kantor Cabang Parepare' => ['logistik', 'rahmat', 'ditolak', 14, 150, 2400, 0, 'Kantor dan gudang transit untuk pengiriman ke wilayah Ajatappareng.', []],
        'Taman Rekreasi Karyawan' => ['karsa', 'andi', 'ditunda', -45, 100, 1500, 310, 'Taman dan lapangan olahraga di lahan bekas gudang.', [
            ['Persiapan', 'Pembersihan lahan', 'andi', -45, -25, 'selesai'],
            ['Persiapan', 'Gambar kerja taman', 'andi', -24, 10, 'berjalan'],
            ['Konstruksi', 'Pekerjaan lapangan olahraga', 'andi', 11, 100, 'belum'],
        ]],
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
        'Pembaruan Jaringan Kantor Cabang' => ['ict', 'fikri', 'berjalan', -65, 55, 2100, 1240, 'Penggantian perangkat jaringan di 18 kantor cabang semua unit.', [
            ['Persiapan', 'Survei jaringan 18 cabang', 'rendi', -65, -45, 'selesai'],
            ['Pengadaan', 'Pembelian perangkat jaringan', 'fikri', -44, -18, 'selesai'],
            ['Pemasangan', 'Pemasangan di cabang Makassar', 'rendi', -17, -7, 'berjalan'],
            ['Pemasangan', 'Pemasangan di cabang luar kota', 'yoga', -4, 32, 'berjalan'],
            ['Serah terima', 'Uji beban dan serah terima', 'fikri', 33, 55, 'belum'],
        ]],
        'Portal Layanan Karyawan' => ['ict', 'dian', 'berjalan', -40, 75, 680, 240, 'Satu pintu untuk cuti, klaim, dan permintaan bantuan ICT dari semua unit.', [
            ['Analisis', 'Pemetaan layanan SDM tiap unit', 'sinta', -40, -26, 'selesai'],
            ['Desain', 'Desain layar portal', 'sinta', -25, -8, 'selesai'],
            ['Pengembangan', 'Masuk dengan akun perusahaan', 'yoga', -7, 10, 'berjalan'],
            ['Pengembangan', 'Pengajuan cuti dan klaim', 'sinta', -3, 30, 'berjalan'],
            ['Uji coba', 'Uji coba bersama Kalla Toyota', 'lina', 31, 52, 'belum'],
            ['Peluncuran', 'Peluncuran bertahap ke semua unit', 'dian', 53, 75, 'belum'],
        ]],
        'Penguatan Keamanan Email' => ['ict', 'dian', 'selesai', -150, -20, 320, 298, 'Verifikasi dua langkah dan penyaring email palsu untuk semua akun.', [
            ['Persiapan', 'Pendataan akun aktif', 'sinta', -150, -125, 'selesai'],
            ['Penerapan', 'Verifikasi dua langkah', 'yoga', -124, -70, 'selesai'],
            ['Penerapan', 'Penyaring email palsu', 'yoga', -69, -40, 'selesai'],
            ['Serah terima', 'Pelatihan pengguna', 'dian', -39, -20, 'selesai'],
        ]],
        'Pusat Data Cadangan' => ['ict', 'fikri', 'diajukan', 30, 210, 5400, 0, 'Salinan sistem utama di lokasi kedua agar layanan tetap jalan saat terjadi gangguan.', []],
        'Ruang Pamer Kendaraan Listrik' => ['kars', 'vina', 'berjalan', -35, 50, 2300, 900, 'Area pamer dan pengisian daya untuk kendaraan listrik.', [
            ['Desain', 'Tata letak ruang pamer', 'vina', -35, -22, 'selesai'],
            ['Konstruksi', 'Pekerjaan interior', 'reza', -21, 8, 'berjalan'],
            ['Instalasi', 'Pemasangan pengisi daya', 'reza', 9, 28, 'belum'],
            ['Peluncuran', 'Pelatihan tenaga penjual', 'vina', 29, 40, 'belum'],
            ['Peluncuran', 'Pembukaan ruang pamer', 'vina', 41, 50, 'belum'],
        ]],
        'Cabang OtoXpert Gowa' => ['otoxpert', 'sari', 'berjalan', -55, 28, 1700, 1320, 'Bengkel servis semua merek dengan enam jalur kerja.', [
            ['Persiapan', 'Sewa dan renovasi bangunan', 'sari', -55, -20, 'selesai'],
            ['Instalasi', 'Pemasangan lift mobil', 'dani', -19, -4, 'selesai'],
            ['Instalasi', 'Izin pembuangan oli bekas', 'dani', -12, 6, 'terhambat', 'Menunggu jadwal pemeriksaan lokasi dari dinas.'],
            ['Peluncuran', 'Perekrutan mekanik', 'sari', -2, 16, 'berjalan'],
            ['Peluncuran', 'Pembukaan cabang', 'sari', 17, 28, 'belum'],
        ]],
        'Peremajaan Bus Cahaya Bone' => ['transport', 'ratna', 'berjalan', -80, 40, 9600, 7100, 'Pembaruan kabin dan mesin 12 bus antarkota.', [
            ['Persiapan', 'Pemeriksaan kondisi 12 bus', 'fajar', -80, -62, 'selesai'],
            ['Pengerjaan', 'Pembaruan enam bus pertama', 'fajar', -61, -15, 'selesai'],
            ['Pengerjaan', 'Pembaruan enam bus kedua', 'fajar', -14, 22, 'berjalan'],
            ['Serah terima', 'Uji jalan', 'ratna', 23, 32, 'belum'],
            ['Serah terima', 'Kembali beroperasi', 'ratna', 33, 40, 'belum'],
        ]],
        'Penjadwalan Kapal Terpadu' => ['lines', 'nurul', 'berjalan', -30, 60, 540, 150, 'Jadwal kapal, muatan, dan bongkar muat dalam satu tampilan.', [
            ['Analisis', 'Pemetaan alur bongkar muat', 'hendra', -30, -16, 'selesai'],
            ['Pengembangan', 'Papan jadwal kapal', 'hendra', -15, 14, 'berjalan'],
            ['Pengembangan', 'Laporan muatan harian', 'nurul', 10, 34, 'belum'],
            ['Uji coba', 'Uji coba satu rute', 'hendra', 35, 48, 'belum'],
            ['Peluncuran', 'Pemakaian di semua rute', 'nurul', 49, 60, 'belum'],
        ]],
        'Lini Produksi U-Ditch' => ['beton', 'indah', 'berjalan', -60, 30, 4200, 4460, 'Lini cetak saluran beton untuk memenuhi pesanan proyek jalan.', [
            ['Persiapan', 'Pengadaan cetakan baja', 'indah', -60, -32, 'selesai'],
            ['Konstruksi', 'Pondasi dan rel produksi', 'akbar', -31, -10, 'selesai'],
            ['Instalasi', 'Pemasangan alat angkat', 'akbar', -9, 7, 'berjalan'],
            ['Uji coba', 'Produksi percobaan', 'akbar', 8, 20, 'belum'],
            ['Uji coba', 'Uji mutu beton', 'indah', 21, 30, 'belum'],
        ]],
        'Klaster Hunian Baru Tahap 2' => ['baruga', 'citra', 'berjalan', -90, 150, 21000, 7400, 'Empat puluh rumah dan taman lingkungan.', [
            ['Persiapan', 'Pematangan lahan', 'yusuf', -90, -55, 'selesai'],
            ['Konstruksi', 'Jalan dan saluran lingkungan', 'yusuf', -54, 12, 'berjalan'],
            ['Konstruksi', 'Pembangunan 40 rumah', 'yusuf', 13, 110, 'belum'],
            ['Pemasaran', 'Rumah contoh', 'citra', -20, 25, 'berjalan'],
            ['Serah terima', 'Serah terima unit pertama', 'citra', 111, 150, 'belum'],
        ]],
        'Pembaruan Dapur Ballroom' => ['persada', 'galih', 'berjalan', -25, 35, 870, 310, 'Dapur berkapasitas 1.500 porsi untuk acara besar.', [
            ['Desain', 'Alur kerja dapur', 'galih', -25, -14, 'selesai'],
            ['Konstruksi', 'Pembongkaran dan saluran air', 'putri', -13, 5, 'berjalan'],
            ['Instalasi', 'Pemasangan peralatan masak', 'putri', 6, 22, 'belum'],
            ['Serah terima', 'Pemeriksaan kebersihan', 'galih', 23, 29, 'belum'],
            ['Serah terima', 'Uji layanan 500 porsi', 'putri', 30, 35, 'belum'],
        ]],
        'Gudang Bahan Baku Smelter' => ['mineral', 'rina', 'berjalan', -70, 65, 12800, 5900, 'Gudang tertutup untuk menjaga kadar air bahan baku.', [
            ['Persiapan', 'Penyelidikan tanah', 'arman', -70, -52, 'selesai'],
            ['Konstruksi', 'Pondasi tiang pancang', 'arman', -51, -4, 'berjalan'],
            ['Konstruksi', 'Rangka dan atap', 'arman', 5, 38, 'belum'],
            ['Instalasi', 'Ban berjalan', 'rina', 30, 54, 'belum'],
            ['Serah terima', 'Uji fungsi', 'rina', 55, 65, 'belum'],
        ]],
        'Pemantauan Debit Air Otomatis' => ['poso', 'yuni', 'berjalan', -45, 45, 1450, 720, 'Sensor debit di lima titik sungai yang terkirim ke ruang kendali.', [
            ['Persiapan', 'Penentuan titik sensor', 'farid', -45, -32, 'selesai'],
            ['Pengadaan', 'Pembelian sensor', 'yuni', -31, -12, 'selesai'],
            ['Instalasi', 'Pemasangan lima sensor', 'farid', -11, 12, 'berjalan'],
            ['Instalasi', 'Sambungan ke ruang kendali', 'farid', 13, 30, 'belum'],
            ['Serah terima', 'Kalibrasi', 'yuni', 31, 45, 'belum'],
        ]],
        'Kajian Lingkungan Lokasi Bendungan' => ['mamuju', 'edi', 'berjalan', -50, 70, 1900, 640, 'Kajian dampak lingkungan sebelum pembangunan dimulai.', [
            ['Persiapan', 'Pengumpulan data awal', 'nisa', -50, -30, 'selesai'],
            ['Kajian', 'Pengambilan contoh air', 'nisa', -29, -9, 'selesai'],
            ['Kajian', 'Pertemuan warga', 'edi', -8, 9, 'terhambat', 'Jadwal balai desa bergeser karena musim panen.'],
            ['Kajian', 'Penyusunan laporan', 'nisa', 10, 48, 'belum'],
            ['Serah terima', 'Sidang hasil kajian', 'edi', 49, 70, 'belum'],
        ]],
        'Jalan Akses Lokasi Pembangkit' => ['kerinci', 'dewi', 'berjalan', -85, 95, 16700, 8200, 'Jalan 9 km untuk membawa alat berat ke lokasi.', [
            ['Persiapan', 'Pengukuran jalur', 'bagus', -85, -66, 'selesai'],
            ['Konstruksi', 'Pembukaan jalur km 0–5', 'bagus', -65, -12, 'selesai'],
            ['Konstruksi', 'Pembukaan jalur km 5–9', 'bagus', -11, 36, 'berjalan'],
            ['Konstruksi', 'Jembatan sementara', 'dewi', 20, 62, 'belum'],
            ['Penyelesaian', 'Pengerasan jalan', 'bagus', 63, 95, 'belum'],
        ]],
        'Laboratorium Sains Baru' => ['athirah', 'fauzan', 'berjalan', -38, 44, 1350, 520, 'Tiga ruang praktik untuk siswa SMP dan SMA.', [
            ['Desain', 'Kebutuhan alat per mata pelajaran', 'laila', -38, -24, 'selesai'],
            ['Konstruksi', 'Renovasi tiga ruang', 'fauzan', -23, 10, 'berjalan'],
            ['Pengadaan', 'Pembelian alat praktik', 'laila', -6, 18, 'berjalan'],
            ['Instalasi', 'Meja dan saluran gas', 'fauzan', 19, 34, 'belum'],
            ['Serah terima', 'Pelatihan guru', 'laila', 35, 44, 'belum'],
        ]],
        'Sistem Akademik Kampus' => ['institute', 'tiara', 'berjalan', -33, 66, 720, 190, 'Rencana studi, nilai, dan kehadiran mahasiswa dalam satu sistem.', [
            ['Analisis', 'Wawancara dosen dan mahasiswa', 'rizky', -33, -20, 'selesai'],
            ['Pengembangan', 'Rencana studi daring', 'rizky', -19, 15, 'berjalan'],
            ['Pengembangan', 'Nilai dan kehadiran', 'rizky', 16, 42, 'belum'],
            ['Uji coba', 'Uji coba satu program studi', 'tiara', 43, 56, 'belum'],
            ['Peluncuran', 'Peluncuran semester baru', 'tiara', 57, 66, 'belum'],
        ]],
        'Sumur Bersih 20 Desa' => ['yayasan', 'iqbal', 'berjalan', -58, 52, 2600, 1180, 'Sumur bor dan penampung air untuk 20 desa.', [
            ['Persiapan', 'Pemilihan desa penerima', 'wahyuni', -58, -42, 'selesai'],
            ['Pengerjaan', 'Sepuluh desa pertama', 'wahyuni', -41, -5, 'selesai'],
            ['Pengerjaan', 'Sepuluh desa kedua', 'wahyuni', -4, 34, 'berjalan'],
            ['Serah terima', 'Uji mutu air', 'iqbal', 35, 45, 'belum'],
            ['Serah terima', 'Pelatihan pengelola desa', 'iqbal', 46, 52, 'belum'],
        ]],
    ];

    /** Peran anggota di tiap proyek. Manajer tidak perlu ditulis. */
    private const DUTIES = [
        'Gudang Distribusi Kariango' => ['wulan' => 'Teknisi lapangan', 'asrul' => 'Pelaksana sipil', 'irfan' => 'Pengawas lapangan'],
        'Sistem Pelacakan Armada' => ['wulan' => 'Analis kebutuhan', 'irfan' => 'Pengembang sistem'],
        'Pelebaran Jalan Akses Pelabuhan' => ['mira' => 'Juru ukur', 'asrul' => 'Pelaksana sipil', 'jufri' => 'Pelaksana aspal'],
        'Perumahan Karyawan Tahap 1' => ['asrul' => 'Pelaksana sipil', 'mira' => 'Pengawas mutu'],
        'Pabrik Campuran Aspal Maros' => ['jufri' => 'Teknisi mesin', 'salma' => 'Teknisi listrik'],
        'Jembatan Timbang Digital' => ['jufri' => 'Teknisi mesin', 'asrul' => 'Pelaksana sipil'],
        'Aplikasi Booking Servis' => ['lina' => 'Desainer aplikasi'],
        'Renovasi Lobi Gedung Kantor' => ['bayu' => 'Desainer interior'],
        'Pemeliharaan Turbin Unit 2' => ['salma' => 'Teknisi turbin'],
        'Pembaruan Jaringan Kantor Cabang' => ['rendi' => 'Teknisi jaringan', 'yoga' => 'Teknisi jaringan'],
        'Portal Layanan Karyawan' => ['sinta' => 'Analis dan desainer', 'yoga' => 'Pengembang', 'lina' => 'Perwakilan Kalla Toyota'],
        'Penguatan Keamanan Email' => ['sinta' => 'Administrasi akun', 'yoga' => 'Teknisi keamanan'],
        'Ruang Pamer Kendaraan Listrik' => ['reza' => 'Pelaksana interior'],
        'Cabang OtoXpert Gowa' => ['dani' => 'Teknisi bengkel'],
        'Peremajaan Bus Cahaya Bone' => ['fajar' => 'Kepala mekanik'],
        'Penjadwalan Kapal Terpadu' => ['hendra' => 'Analis dan pengembang'],
        'Lini Produksi U-Ditch' => ['akbar' => 'Teknisi produksi'],
        'Klaster Hunian Baru Tahap 2' => ['yusuf' => 'Pelaksana sipil'],
        'Pembaruan Dapur Ballroom' => ['putri' => 'Pengawas lapangan'],
        'Gudang Bahan Baku Smelter' => ['arman' => 'Pelaksana sipil'],
        'Pemantauan Debit Air Otomatis' => ['farid' => 'Teknisi sensor'],
        'Kajian Lingkungan Lokasi Bendungan' => ['nisa' => 'Peneliti lingkungan'],
        'Jalan Akses Lokasi Pembangkit' => ['bagus' => 'Pengawas lapangan'],
        'Laboratorium Sains Baru' => ['laila' => 'Pengadaan alat'],
        'Sistem Akademik Kampus' => ['rizky' => 'Pengembang'],
        'Sumur Bersih 20 Desa' => ['wahyuni' => 'Pendamping desa'],
    ];

    /** judul tugas => deskripsi, untuk proyek yang dipakai di alur demo. */
    private const DESCRIPTIONS = [
        'Survei lokasi dan pengukuran' => "Ukur batas lahan dan kontur tanah sebagai dasar gambar kerja.\n\nHasil yang diharapkan: peta kontur dan titik batas lahan.",
        'Pengurusan izin bangunan' => "Siapkan berkas dan urus izin bangunan sampai terbit.\n\nHasil yang diharapkan: salinan izin yang sudah ditandatangani.",
        'Pekerjaan pondasi' => "Galian, pembesian, dan pengecoran pondasi seluruh bangunan.\n\nHasil yang diharapkan: laporan uji beton dan foto setiap titik pondasi.",
        'Pemasangan rangka baja' => "Pasang kolom, balok, dan rangka atap baja sesuai gambar kerja.\n\nHasil yang diharapkan: foto setiap bentang yang terpasang dan berita acara pemeriksaan sambungan.",
        'Pemasangan atap dan dinding' => "Pasang penutup atap dan panel dinding setelah rangka baja dinyatakan selesai.\n\nHasil yang diharapkan: foto hasil pemasangan dan catatan uji kebocoran.",
        'Instalasi listrik dan penerangan' => "Tarik kabel, pasang panel, dan pasang lampu di area gudang dan kantor.\n\nHasil yang diharapkan: hasil uji instalasi.",
        'Pemasangan rak dan dok muat' => "Pasang rak penyimpanan dan dok muat sesuai denah.\n\nHasil yang diharapkan: foto hasil dan catatan uji beban rak.",
        'Uji fungsi dan serah terima' => "Periksa semua fungsi gudang bersama unit pengguna, lalu serahkan.\n\nHasil yang diharapkan: berita acara serah terima yang ditandatangani.",
        'Pemasangan GPS di 20 truk' => "Pasang dan uji perangkat GPS di 20 truk pertama.\n\nHasil yang diharapkan: daftar truk beserta foto perangkat yang terpasang.",
        'Peta posisi armada' => "Tampilkan posisi semua truk di satu peta.\n\nHasil yang diharapkan: tangkapan layar peta dengan data truk yang sudah terpasang GPS.",
        'Galian dan timbunan segmen 2' => "Galian dan timbunan badan jalan segmen 2.\n\nHasil yang diharapkan: foto progres dan hasil uji kepadatan.",
        'Lapis pondasi agregat' => "Hampar dan padatkan lapis pondasi agregat.\n\nHasil yang diharapkan: hasil uji kepadatan setiap segmen.",
    ];

    /** Alamat email semua akun contoh, yang bisa dimasuki tanpa kata sandi saat mode demo. */
    public static function emails(): array
    {
        return array_map(fn (string $key) => "$key@projectx.test", array_keys(self::PEOPLE));
    }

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

            // Mengisi ulang akun, misalnya untuk mengganti kata sandi, tidak boleh menggandakan proyek.
            if (! Project::exists()) {
                self::fill();
            }
        });
    }

    /** Mengembalikan proyek dan kalender. Akun tidak disentuh supaya presenter tetap masuk. */
    public static function reset(): void
    {
        $oldFiles = Storage::directories('bukti');
        DB::transaction(function () {
            Notice::query()->delete();
            CalendarEvent::query()->delete();
            Project::query()->delete();
            self::fill();
        });
        // Setelah transaksi, supaya berkas tidak hilang bila pengisian gagal.
        array_map(Storage::deleteDirectory(...), $oldFiles);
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
            $project->members()->attach(collect($tasks)->pluck(2)->push($manager)->unique()
                ->mapWithKeys(fn ($key) => [$people[$key] => ['duty' => self::DUTIES[$name][$key] ?? null]]));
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
        self::progressMeetings($projects);
        self::taskDetails();
        self::minutes($projects);
        History::rebuild();
        self::recentChanges();
    }

    private static function approvals(array $projects, $people, callable $day): void
    {
        $scale = $projects['Jembatan Timbang Digital'];
        $scale->approvals()->create([
            'requested_by' => $people['suriani'], 'type' => ApprovalType::Anggaran, 'status' => ApprovalStatus::Menunggu,
            'old_value' => $scale->budget, 'new_value' => 860_000_000,
            'reason' => 'Sewa alat angkat 25 ton belum masuk anggaran awal.',
        ]);
        // Diajukan manajer, jadi melewati Kepala Unit lebih dulu.
        $projects['Dealer Baru Palopo']->approvals()->forceCreate([
            'endorsed_by' => $people['fitriani'], 'endorsed_at' => now()->subDays(2), 'created_at' => now()->subDays(4),
            'requested_by' => $people['dedi'], 'type' => ApprovalType::ProyekBaru, 'status' => ApprovalStatus::Menunggu,
            'reason' => 'Pelanggan di Luwu Raya harus menempuh lebih dari 5 jam ke bengkel terdekat.',
        ]);

        $projects['Pusat Data Cadangan']->approvals()->create([
            'requested_by' => $people['anwar'], 'type' => ApprovalType::ProyekBaru, 'status' => ApprovalStatus::Menunggu,
            'reason' => 'Semua unit bergantung pada satu lokasi server. Gangguan di sana menghentikan layanan seluruh grup.',
        ]);

        $projects['Kantor Cabang Parepare']->approvals()->forceCreate([
            'requested_by' => $people['rahmat'], 'type' => ApprovalType::ProyekBaru, 'status' => ApprovalStatus::Ditolak,
            'new_value' => $projects['Kantor Cabang Parepare']->budget,
            'reason' => 'Kiriman ke Parepare dan sekitarnya masih bergantung pada gudang sewaan.',
            'endorsed_by' => $people['syamsul'], 'endorsed_at' => now()->subDays(9), 'created_at' => now()->subDays(12),
            'decided_by' => $people['nurhayati'], 'decided_at' => now()->subDays(4),
            'note' => 'Bandingkan dulu biaya membangun dengan biaya sewa selama lima tahun.',
        ]);
        $projects['Taman Rekreasi Karyawan']->approvals()->forceCreate([
            'requested_by' => $people['andi'], 'type' => ApprovalType::Status, 'status' => ApprovalStatus::Disetujui,
            'old_value' => 'berjalan', 'new_value' => 'ditunda',
            'reason' => 'Lahan dipakai sementara untuk material proyek pelabuhan.',
            'decided_by' => $people['nurhayati'], 'decided_at' => now()->subDays(3), 'created_at' => now()->subDays(5),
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
        // Diajukan ulang dan sudah disetujui Kepala Unit, sekarang menunggu Direksi.
        $lobby->approvals()->forceCreate([
            'requested_by' => $people['nadia'], 'type' => ApprovalType::Anggaran, 'status' => ApprovalStatus::Menunggu,
            'old_value' => $lobby->budget, 'new_value' => 1_450_000_000,
            'reason' => 'Harga granit naik dan ada tambahan lift kursi roda. Angka ini memakai penawaran terendah dari tiga pemasok.',
            'endorsed_by' => $people['yusran'], 'endorsed_at' => now()->subDay(), 'created_at' => now()->subDays(3),
        ]);
    }

    private static function conversation(array $projects, $people): void
    {
        $notes = [
            ['Pelebaran Jalan Akses Pelabuhan', 'ridwan', 'Mohon foto kondisi KM 1,8 ditambahkan di dokumen.', 'Foto sudah saya tambahkan di Laporan bulan terakhir.'],
            ['Pelebaran Jalan Akses Pelabuhan', 'hasnah', 'Kapan pemindahan pipa di KM 1,8 dimulai?', 'Sudah dijadwalkan bersama pemilik pipa pekan ini.'],
            ['Renovasi Lobi Gedung Kantor', 'nurhayati', 'Realisasi sudah di atas anggaran. Apa rencana penutupannya?'],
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
            ['Pembaruan Jaringan Kantor Cabang', 'fikri', 'meeting', 'Rapat pemasangan jaringan cabang', 1, '13:00', 60, 'Daring', ['rendi', 'yoga', 'anwar']],
            ['Portal Layanan Karyawan', 'dian', 'meeting', 'Tinjauan desain portal karyawan', 6, '10:00', 90, 'Daring', ['sinta', 'yoga', 'lina', 'anwar']],
            ['Klaster Hunian Baru Tahap 2', 'citra', 'event', 'Pembukaan rumah contoh', 9, '09:00', 180, 'Bukit Baruga', ['yusuf', 'mulyadi']],
            ['Sumur Bersih 20 Desa', 'iqbal', 'event', 'Serah terima sumur desa ke-10', 3, '10:00', 120, 'Kabupaten Bone', ['wahyuni', 'khadijah']],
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

            if ($task->status === TaskStatus::Terhambat) {
                $since = $start->copy()->addDays((int) ceil($start->diffInDays(now()) / 2));
                $log($since, ['type' => 'status', 'status' => TaskStatus::Terhambat, 'body' => $task->blocked_reason]);
                TaskLog::forceCreate(['task_id' => $task->id, 'user_id' => $task->project->manager_id, 'type' => 'catatan', 'body' => 'Tolong kabari di sini setiap ada perkembangan.', 'created_at' => $since->copy()->addHours(2)->min(now()), 'updated_at' => now()]);
            }
            if ($task->status === TaskStatus::Selesai) {
                $end = $task->due_date->copy()->setTime(15, 0);
                $name = "Laporan hasil $task->title.pdf";
                $content = self::pdf(['Laporan hasil pekerjaan (data contoh)', '', "Proyek: {$task->project->name}", "Tugas: $task->title", "Tahap: $task->phase", "Penanggung jawab: {$task->assignee->name}", "Selesai: {$end->translatedFormat('j F Y')}"]);
                $path = $task->fileFolder().'/laporan-hasil.pdf';
                Storage::put($path, $content);
                TaskFile::forceCreate(['task_id' => $task->id, 'user_id' => $task->assignee_id, 'name' => $name, 'path' => $path, 'mime' => 'application/pdf', 'size' => strlen($content), 'created_at' => $end->min(now()), 'updated_at' => now()]);
                $log($end, ['type' => 'bukti', 'body' => $name]);
                $log($end->copy()->addMinutes(5), ['type' => 'status', 'status' => TaskStatus::Selesai]);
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
        'Gudang Distribusi Kariango' => ['Baja WF 300 masih tertahan di pelabuhan. Pondasi sudah siap, sehingga regu rangka menunggu material. Pemasok menjanjikan pengiriman minggu depan.', [
            'Siapkan regu atap supaya langsung mulai setelah rangka berdiri' => 'Pemasangan atap dan dinding',
            'Minta jadwal kirim tertulis dari pemasok baja' => null,
            'Cari pemasok cadangan untuk sisa baja WF 300' => null,
        ]],
        'Pelebaran Jalan Akses Pelabuhan' => ['Segmen 2 terhenti di KM 1,8 karena pipa air belum dipindahkan. Pekerjaan agregat di segmen 1 tetap berjalan.', [
            'Kerjakan lapis agregat segmen 1 lebih dulu' => 'Lapis pondasi agregat',
            'Tetapkan tanggal pemindahan pipa bersama pemiliknya' => null,
        ]],
        'Renovasi Lobi Gedung Kantor' => ['Biaya granit dan lift kursi roda melewati anggaran. Tambahan anggaran diajukan dengan tiga penawaran sebagai pembanding.', [
            'Pasang papan petunjuk setelah lift selesai diuji' => 'Pencahayaan dan papan petunjuk',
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

    /** Kejadian beberapa hari terakhir: realisasi yang diperbarui, undangan meeting, dan tugas yang segera dimulai. */
    private static function recentChanges(): void
    {
        foreach (Project::where('status', ProjectStatus::Berjalan)->with('manager')->orderBy('id')->get() as $i => $project) {
            $at = now()->subDays(1 + $i % 7)->setTime(16, 5 + $i);
            $old = intdiv($project->spent * 94, 100_000_000) * 1_000_000;
            $project->log($project->manager, 'anggaran', 'memperbarui realisasi', Present::rupiah($old).' menjadi '.Present::rupiah($project->spent), $at);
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
