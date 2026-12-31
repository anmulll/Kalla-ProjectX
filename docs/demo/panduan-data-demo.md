# Panduan data demo

Semua nama orang, project, dan angka fiktif. Tanggal dihitung dari hari data diisi, jadi kondisi di bawah berlaku pada hari itu. Isi ulang sebelum merekam atau menguji supaya kondisinya segar.

## Mengisi ulang

- **Nomor kembali sama** (disarankan untuk rekaman dan test otomatis): `php artisan migrate:fresh --seed`. Ini menghapus seluruh isi database yang sedang dipakai, termasuk akun tambahan. Arahkan `DB_DATABASE` dan `LARAVEL_STORAGE_PATH` ke database yang dimaksud.
- **Dari aplikasi:** masuk sebagai Kepala ICT, klik **Reset data demo**. Akun tambahan tetap ada, tetapi nomor project dan task berubah, jadi cari lewat namanya.

## Masuk

Buka `/masuk`, lalu klik tombol peran. Tidak perlu kata sandi (mode demo).

| Tombol | Orang | Dipakai untuk |
| --- | --- | --- |
| Kepala ICT | Anwar Sadikin | melihat semua unit, memutuskan approval |
| Project Manager | Rahmat Hidayat | Sistem Gudang Terpadu dan Sistem Pelacakan Armada |
| Member | Irfan Maulana | task blocked, over capacity, revisi |
| User Syamsul | Syamsul Bahri (Bumi Logistik Utama) | melihat project unitnya dan memberi feedback |

## Skenario

Nomor di alamat berlaku sesudah `migrate:fresh --seed`.

| Skenario | Peran | Alamat | Yang terlihat |
| --- | --- | --- | --- |
| Ringkasan pimpinan | Kepala ICT | `/`, `/ringkasan` | project overdue, at risk, over budget, dan yang menunggu keputusan |
| Project terlambat | Kepala ICT | `/proyek/1` | pemindai barcode blocked, 4 task lain ikut tertahan |
| Kirim feedback | User Syamsul | `/proyek/1` | satu pertanyaan sudah ada dan belum dibalas |
| Balas feedback, ajukan jadwal | Project Manager | `/proyek/1` | balas, lalu ajukan perubahan deadline |
| Putuskan approval | Kepala ICT | `/persetujuan` | 4 request menunggu: 2 project baru, 2 perubahan budget |
| Task blocked | Member | `/tugas/4` | alasan blocked dan catatan PM |
| Hasil dikembalikan | Member | `/tugas/12` | alasan revisi dari PM |
| Periksa hasil kerja | Project Manager | `/tugas/17` | task done yang belum di-review |
| Beban kerja | Kepala ICT | `/tim` | Irfan over capacity, orang lain longgar sampai penuh |
| Over budget | Kepala ICT | `/proyek/4` | Layar Informasi Ruang Pamer melewati budget |
| Kinerja enam bulan | Kepala ICT | `/kinerja` | trend on time, gauge KPI, dan unit di bawah target |
| Buat project dari PRD | Project Manager | tombol **Submit project** di `/proyek` | unggah berkas Word di folder ini |

## Yang sengaja kosong

Panel GitHub di halaman project kosong sampai sebuah repo dihubungkan.
