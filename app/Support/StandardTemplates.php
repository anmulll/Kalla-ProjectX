<?php

namespace App\Support;

use App\Models\ProjectTemplate;

/** Template bawaan untuk semua unit. Dipasang oleh migrasi dan tidak bisa dihapus dari aplikasi. */
class StandardTemplates
{
    /**
     * nama => [deskripsi, lama hari, tugas, bagian anggaran dalam persen, risiko].
     * Tugas: [tahap, judul, hari mulai, hari tenggat, nomor urut tugas yang ditunggu mulai dari 0].
     * Risiko: [judul, kemungkinan, dampak, penanganan].
     */
    private const TEMPLATES = [
        'Pembangunan fisik' => ['Untuk gudang, kantor, pabrik, jalan, dan bangunan lain.', 180, [
            ['Persiapan', 'Survei lokasi dan pengukuran', 0, 14],
            ['Persiapan', 'Gambar kerja dan rincian biaya', 10, 34, 0],
            ['Persiapan', 'Pengurusan izin', 14, 48, 0],
            ['Pengadaan', 'Pemilihan pelaksana dan pemasok', 34, 55, 1],
            ['Konstruksi', 'Pekerjaan tanah dan pondasi', 55, 85, 2, 3],
            ['Konstruksi', 'Struktur utama', 85, 125, 4],
            ['Konstruksi', 'Atap, dinding, dan penyelesaian', 120, 155],
            ['Instalasi', 'Listrik, air, dan peralatan', 130, 165],
            ['Serah terima', 'Pemeriksaan mutu', 165, 173, 6, 7],
            ['Serah terima', 'Perbaikan akhir dan serah terima', 173, 180, 8],
        ], ['Material' => 46, 'Tenaga kerja' => 22, 'Peralatan' => 14, 'Jasa dan vendor' => 8, 'Perizinan' => 4, 'Operasional' => 6], [
            ['Hujan menghentikan pekerjaan luar', 2, 2, 'Dahulukan pekerjaan pondasi dan atap di bulan kering.'],
            ['Material terlambat tiba', 2, 3, 'Pesan lebih awal dan siapkan pemasok cadangan.'],
            ['Izin terbit lebih lama dari rencana', 2, 3, 'Ajukan izin sejak survei selesai dan pantau setiap minggu.'],
        ]],
        'Sistem dan aplikasi' => ['Untuk aplikasi baru, penggantian sistem, dan digitalisasi proses.', 120, [
            ['Analisis', 'Wawancara kebutuhan pengguna', 0, 14],
            ['Analisis', 'Daftar kebutuhan disepakati', 14, 21, 0],
            ['Desain', 'Desain alur dan layar', 21, 38, 1],
            ['Pengembangan', 'Pengembangan fitur utama', 38, 75, 2],
            ['Pengembangan', 'Sambungan ke sistem lain', 55, 82],
            ['Uji coba', 'Uji coba bersama satu unit', 82, 98, 3, 4],
            ['Uji coba', 'Perbaikan hasil uji coba', 98, 106, 5],
            ['Peluncuran', 'Pelatihan pengguna', 104, 113],
            ['Peluncuran', 'Peluncuran dan pendampingan', 113, 120, 6, 7],
        ], ['Tenaga kerja' => 42, 'Jasa dan vendor' => 28, 'Peralatan' => 20, 'Operasional' => 10], [
            ['Kebutuhan berubah di tengah pengembangan', 3, 2, 'Sepakati daftar kebutuhan secara tertulis. Permintaan baru masuk tahap berikutnya.'],
            ['Pengguna tetap memakai cara lama', 2, 3, 'Libatkan satu unit sejak awal dan dampingi dua minggu pertama.'],
            ['Data lama tidak bisa dipindahkan', 2, 3, 'Uji pemindahan dengan sebagian data sebelum uji coba.'],
        ]],
        'Pembukaan cabang' => ['Untuk dealer, bengkel, kantor cabang, dan gerai baru.', 150, [
            ['Persiapan', 'Kajian lokasi dan pasar', 0, 21],
            ['Persiapan', 'Kontrak sewa atau pembelian lahan', 21, 40, 0],
            ['Persiapan', 'Izin usaha dan bangunan', 30, 65],
            ['Konstruksi', 'Renovasi dan tata ruang', 65, 110, 1, 2],
            ['Instalasi', 'Peralatan, jaringan, dan papan nama', 100, 128],
            ['Peluncuran', 'Perekrutan dan pelatihan staf', 90, 135],
            ['Peluncuran', 'Uji operasional', 135, 144, 3, 4, 5],
            ['Peluncuran', 'Pembukaan cabang', 144, 150, 6],
        ], ['Material' => 32, 'Tenaga kerja' => 20, 'Peralatan' => 24, 'Jasa dan vendor' => 8, 'Perizinan' => 5, 'Operasional' => 11], [
            ['Izin terbit setelah tanggal pembukaan', 2, 3, 'Tetapkan tanggal pembukaan setelah semua izin terbit.'],
            ['Staf belum siap saat pembukaan', 2, 2, 'Mulai perekrutan dua bulan sebelum uji operasional.'],
        ]],
        'Pemeliharaan besar' => ['Untuk turbin, mesin pabrik, armada, dan peralatan besar.', 60, [
            ['Persiapan', 'Pemeriksaan kondisi awal', 0, 7],
            ['Persiapan', 'Pemesanan suku cadang', 7, 25, 0],
            ['Persiapan', 'Rencana keselamatan kerja', 7, 15, 0],
            ['Pekerjaan', 'Pembongkaran', 25, 33, 1, 2],
            ['Pekerjaan', 'Penggantian dan perbaikan', 33, 45, 3],
            ['Pekerjaan', 'Perakitan kembali', 45, 53, 4],
            ['Uji coba', 'Uji fungsi dan kembali beroperasi', 53, 60, 5],
        ], ['Material' => 48, 'Tenaga kerja' => 20, 'Peralatan' => 14, 'Jasa dan vendor' => 14, 'Operasional' => 4], [
            ['Suku cadang tidak cocok atau terlambat', 2, 3, 'Ukur dan cocokkan nomor suku cadang sebelum memesan.'],
            ['Kerusakan tambahan ditemukan saat dibongkar', 3, 2, 'Sisakan waktu dan anggaran cadangan untuk perbaikan tambahan.'],
        ]],
    ];

    public static function install(): void
    {
        foreach (self::TEMPLATES as $name => [$description, $days, $tasks, $costs, $risks]) {
            ProjectTemplate::create(['name' => $name, 'description' => $description, 'content' => [
                'days' => $days,
                'tasks' => array_map(fn (array $t) => ['phase' => $t[0], 'title' => $t[1], 'description' => null, 'start' => $t[2], 'end' => $t[3], 'after' => array_slice($t, 4)], $tasks),
                'costs' => $costs,
                'risks' => array_map(fn (array $r) => array_combine(['title', 'likelihood', 'impact', 'mitigation'], $r), $risks),
            ]]);
        }
    }
}
