<?php

namespace App\Support;

use App\Models\ProjectTemplate;

/** Template bawaan. Dipasang oleh migrasi dan tidak bisa dihapus dari aplikasi. */
class StandardTemplates
{
    /**
     * nama => [deskripsi, lama hari, tugas, bagian anggaran dalam persen, risiko].
     * Tugas: [tahap, judul, hari mulai, hari tenggat, nomor urut tugas yang ditunggu mulai dari 0].
     * Risiko: [judul, kemungkinan, dampak, penanganan].
     */
    private const TEMPLATES = [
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
        'Jaringan dan perangkat' => ['Untuk jaringan, server, dan perangkat di kantor atau cabang.', 90, [
            ['Persiapan', 'Survei lokasi dan perangkat lama', 0, 12],
            ['Persiapan', 'Rancangan jaringan dan daftar perangkat', 12, 22, 0],
            ['Pengadaan', 'Penawaran dan pembelian perangkat', 22, 45, 1],
            ['Pemasangan', 'Pemasangan di lokasi pertama', 45, 53, 2],
            ['Pemasangan', 'Pemasangan di lokasi lain', 53, 76, 3],
            ['Uji coba', 'Uji beban dan keamanan', 76, 83, 4],
            ['Serah terima', 'Pelatihan petugas dan serah terima', 83, 90, 5],
        ], ['Peralatan' => 55, 'Jasa dan vendor' => 22, 'Tenaga kerja' => 15, 'Operasional' => 8], [
            ['Layanan terputus saat penggantian', 3, 2, 'Kerjakan di luar jam layanan dan siapkan jalur cadangan.'],
            ['Perangkat terlambat tiba', 2, 3, 'Pesan perangkat lokasi terjauh lebih dulu.'],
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
