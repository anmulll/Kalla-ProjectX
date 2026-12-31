# Software Requirements Specification (SRS)

## Kalla ProjectX

| | |
| --- | --- |
| Versi dokumen | 1.0 |
| Tanggal | 31 Desember 2026 |
| Disusun oleh | [nama penyusun] |
| Status | Draf untuk ditinjau pembimbing |
| Dokumen terkait | [PRD](PRD.md), [Arsitektur sistem](ARSITEKTUR.md) |

## 1. Pendahuluan

### 1.1 Tujuan

Dokumen ini menetapkan apa yang harus dilakukan Kalla ProjectX, aturan yang dipakainya, dan batas kualitasnya. Isinya disusun dari kode yang sudah berjalan.

### 1.2 Lingkup

Aplikasi web untuk mengelola proyek Departemen ICT Kalla: pengajuan, persetujuan, tugas, jadwal, anggaran, risiko, dokumen, meeting, notifikasi, dan laporan.

### 1.3 Istilah

| Istilah | Arti |
| --- | --- |
| PM | Project Manager |
| Unit pengguna | Unit bisnis yang akan memakai hasil proyek |
| Tenggat | Tanggal tugas yang berlaku sekarang |
| Tenggat rencana | Tanggal yang dikunci sebagai ukuran keterlambatan |
| Bobot | Lama rencana tugas dalam hari |

## 2. Gambaran umum

### 2.1 Lingkungan operasi

| Sisi | Kebutuhan |
| --- | --- |
| Server | PHP 8.3 atau lebih baru, MySQL 8, ekstensi zip |
| Pengguna | Peramban modern di laptop atau ponsel |
| Zona waktu | Asia/Makassar (WITA) |

### 2.2 Batasan

- Server-side memakai Laravel 13, antarmuka React 19 dengan Inertia.
- Tampilan mengikuti KALLA Design System.
- Kueri pergeseran jadwal memakai fungsi khusus MySQL.

## 3. Hak akses

| Tindakan | Kepala ICT | PM | Member | User |
| --- | --- | --- | --- | --- |
| Proyek yang terlihat | Semua | Yang dikelola atau diikuti | Yang diikuti | Untuk unitnya dan semua unit, setelah disetujui |
| Membuat draf proyek | Ya | Ya | Tidak | Tidak |
| Mengisi dan mengajukan draf | Tidak | Proyeknya | Tidak | Tidak |
| Memutuskan pengajuan | Ya | Tidak | Tidak | Tidak |
| Menarik pengajuan | Tidak | Proyeknya | Tidak | Tidak |
| Mengganti PM | Ya | Tidak | Tidak | Tidak |
| Mengelola tugas, tim, anggaran, risiko, dokumen | Tidak | Proyeknya | Tidak | Tidak |
| Mengubah status tugas dan mengunggah bukti | Tidak | Proyeknya | Tugasnya | Tidak |
| Menulis catatan tugas | Ya | Ya | Ya | Tidak |
| Membuat meeting proyek | Ya | Proyeknya | Tidak | Tidak |
| Membuat acara umum | Ya | Tidak | Tidak | Tidak |
| Menulis feedback | Ya | Ya | Ya | Ya |
| Membalas feedback | Tidak | Proyeknya | Tidak | Tidak |
| Menghubungkan repo GitHub | Ya | Proyeknya | Tidak | Tidak |

Pengelola akun (izin terpisah dari peran) mengelola akun dan unit. Pengaturan ruang kerja, warna proyek, dan jam kerja bisa diubah Kepala ICT atau pengelola akun.

Menu yang tampil: PM tanpa Overview; Member tanpa Overview, Performance, dan Approval; User tanpa Overview, Task, Tim, dan Approval.

## 4. Kebutuhan fungsional

Prioritas: **W** wajib, **P** penting.

### 4.1 Autentikasi dan akun

| ID | Kebutuhan | Pr. |
| --- | --- | --- |
| AUTH-1 | Masuk dengan email dan kata sandi, serta keluar | W |
| AUTH-2 | Setiap pembacaan dan perubahan data diperiksa haknya di server | W |
| AUTH-3 | Pengelola menambah akun; sistem membuat kata sandi sementara yang tampil sekali dan wajib diganti saat masuk pertama | W |
| AUTH-4 | Ganti kata sandi mengeluarkan perangkat lain | W |
| AUTH-5 | Akun nonaktif langsung keluar, tidak bisa dipilih, dan tidak menerima notifikasi | W |
| AUTH-6 | Akun yang masih memegang proyek, tugas, atau risiko terbuka tidak bisa dinonaktifkan | W |
| AUTH-7 | Perubahan akun dan unit dicatat | P |
| AUTH-8 | Mode demo menyediakan masuk cepat per akun contoh, dan selalu mati di lingkungan production | W |

### 4.2 Proyek

| ID | Kebutuhan | Pr. |
| --- | --- | --- |
| PRJ-1 | Membuat draf berisi nama, unit pengguna (satu atau semua unit), dan PM | W |
| PRJ-2 | Mengunggah PRD format .docx dan membaca deskripsi, tanggal mulai, tenggat, anggaran, dan daftar tugas | P |
| PRJ-3 | Menyediakan templat PRD untuk diunduh dan menampilkan apa yang terbaca serta yang tidak | P |
| PRJ-4 | Mengusulkan penanggung jawab tugas berdasarkan peran di tim dan beban yang paling ringan | P |
| PRJ-5 | Mengajukan draf hanya bila PRD ada, data lengkap, ada tugas, dan semua tugas di dalam jadwal proyek | W |
| PRJ-6 | Memulai proyek hanya bila ada tugas, dokumen SRS dan Arsitektur ada, tidak ada tugas lewat tenggat, tenggat proyek belum lewat, dan tidak ada pengajuan status yang menunggu | W |
| PRJ-7 | Menampilkan daftar proyek sebagai kartu atau tabel, dengan saringan unit, sektor, dan kondisi | P |
| PRJ-8 | Halaman proyek menampilkan kondisi, progres, jadwal, anggaran, tugas, tim, risiko, meeting, dokumen, feedback, dan riwayat | W |
| PRJ-9 | Kepala ICT dapat mengganti PM; PM lama tetap anggota tim | W |
| PRJ-10 | Pada proyek yang ditunda, selesai, atau dibatalkan, tugas, tim, dokumen, anggaran, dan risiko hanya bisa dibaca | W |
| PRJ-11 | Riwayat proyek mencatat siapa mengubah apa dan kapan, dan tidak bisa diubah lewat aplikasi | W |

### 4.3 Tugas

| ID | Kebutuhan | Pr. |
| --- | --- | --- |
| TGS-1 | PM menambah, mengubah, dan menghapus tugas | W |
| TGS-2 | Tugas punya satu penanggung jawab, tahap, tanggal mulai, tenggat, status, dan opsional perkiraan jam serta prioritas | W |
| TGS-3 | Status: To Do, In Progress, Blocked (wajib alasan), Done | W |
| TGS-4 | Tampilan Board (seret kartu), List, dan Table | W |
| TGS-5 | Jadwal bisa digeser dan diubah panjangnya langsung di timeline | P |
| TGS-6 | Ketergantungan antar tugas; tugas yang saling menunggu ditolak | W |
| TGS-7 | Tugas yang masih menunggu tidak bisa dimulai atau diselesaikan | W |
| TGS-8 | Checklist di dalam tugas | P |
| TGS-9 | Unggah bukti berupa foto, PDF, Word, Excel, atau PowerPoint | W |
| TGS-10 | Catatan tugas dengan sebutan @nama | P |
| TGS-11 | PM menerima hasil atau meminta revisi dengan alasan | W |
| TGS-12 | Perubahan status dan jadwal bisa langsung diurungkan | P |
| TGS-13 | Tenggat tugas yang sudah Done tidak bisa diubah | W |
| TGS-14 | Setelah proyek berjalan, tugas yang Done, sudah punya bukti, atau lewat tenggat rencana tidak bisa dihapus | W |

### 4.4 Persetujuan

| ID | Kebutuhan | Pr. |
| --- | --- | --- |
| APR-1 | Jenis pengajuan: proyek baru, jadwal, anggaran, dan status (tunda, lanjutkan, batalkan, serah terima, buka lagi) | W |
| APR-2 | Setiap pengajuan disertai alasan; penolakan wajib disertai catatan | W |
| APR-3 | Satu jenis pengajuan hanya boleh satu yang menunggu per proyek | W |
| APR-4 | Keputusan dan akibatnya disimpan sekaligus dan tidak bisa diputuskan dua kali | W |
| APR-5 | Persetujuan jadwal memundurkan tenggat proyek dan tugas yang belum selesai | W |
| APR-6 | Anggaran baru tidak boleh lebih kecil dari realisasi atau jumlah rincian | W |
| APR-7 | Serah terima disetujui hanya bila semua syarat penutupan terpenuhi | W |
| APR-8 | Pengaju dapat menarik pengajuan yang belum diputuskan | W |

### 4.5 Anggaran, risiko, tim, dan beban kerja

| ID | Kebutuhan | Pr. |
| --- | --- | --- |
| ANG-1 | Rincian anggaran per tujuh kategori, tidak melebihi anggaran proyek | W |
| ANG-2 | Selama proyek berjalan, mencatat, mengubah, dan menghapus pengeluaran; realisasi selalu sama dengan jumlahnya | W |
| ANG-3 | Kurva-S rencana, pekerjaan selesai, dan biaya terpakai | W |
| RSK-1 | Risiko dengan kemungkinan dan dampak bernilai 1 sampai 3, cara menangani, dan penanggung jawab | W |
| RSK-2 | Status risiko: terbuka, terjadi, ditutup | W |
| TIM-1 | PM menambah dan mengeluarkan anggota serta mengisi perannya di proyek | W |
| TIM-2 | Anggota yang masih memegang tugas atau risiko terbuka tidak bisa dikeluarkan | W |
| TIM-3 | Beban harian per orang dibandingkan jam kerja per minggu | P |

### 4.6 Kalender, dokumen, dan feedback

| ID | Kebutuhan | Pr. |
| --- | --- | --- |
| KAL-1 | Kalender memuat meeting, acara, dan tenggat tugas | W |
| KAL-2 | Membuat, mengubah, dan menghapus meeting dengan peserta dan lokasi | W |
| KAL-3 | Notulen ditulis setelah meeting dimulai; tulisan yang akan menimpa milik orang lain ditolak | P |
| KAL-4 | Keputusan meeting bisa dijadikan tugas | P |
| DOK-1 | Menambah dokumen berupa berkas atau tautan, dengan jenisnya | W |
| DOK-2 | Berkas hanya bisa dibuka oleh yang boleh melihat proyeknya | W |
| DOK-3 | Dokumen proyek bisa dikaitkan ke tugas | P |
| FDB-1 | Siapa pun yang boleh melihat proyek dapat memberi feedback | W |
| FDB-2 | PM membalas feedback | W |

### 4.7 Notifikasi, laporan, dan lainnya

| ID | Kebutuhan | Pr. |
| --- | --- | --- |
| NTF-1 | Memberi tahu pihak terkait saat pengajuan, tugas, meeting, tim, anggaran, atau feedback berubah | W |
| NTF-2 | Pengingat tenggat, tugas tanpa kabar, meeting, pengajuan menunggu, tugas terhambat, dan kelebihan beban | W |
| NTF-3 | Mengirim ringkasan notifikasi yang belum dibaca lewat email, bisa dimatikan tiap orang | P |
| LPR-1 | Laporan siap cetak per proyek dan rekap per unit | P |
| LPR-2 | Ekspor proyek ke Excel; impor tugas dan pengeluaran dari Excel | P |
| CRI-1 | Mencari proyek, tugas, orang, meeting, dan dokumen, sebatas yang boleh dilihat | P |
| KIN-1 | Empat KPI dengan target, tren 6 bulan, dan rincian per unit; tanpa penilaian per orang | P |
| GIT-1 | Menampilkan aktivitas repo GitHub yang dihubungkan ke proyek | P |
| SET-1 | Pengaturan nama ruang kerja, awal minggu, warna proyek, dan jenis pengingat | P |

## 5. Aturan bisnis

### 5.1 Status proyek

| Dari | Ke | Pemicu |
| --- | --- | --- |
| Draf | Menunggu approval | PM mengajukan |
| Menunggu approval | Persiapan | Kepala ICT menyetujui |
| Menunggu approval | Ditolak | Kepala ICT menolak |
| Menunggu approval | Ditarik | PM menarik pengajuan |
| Ditolak atau Ditarik | Menunggu approval | PM memperbaiki dan mengajukan lagi |
| Persiapan | Berjalan | PM memulai proyek |
| Persiapan | Dibatalkan | Pengajuan disetujui |
| Berjalan | Ditunda atau Dibatalkan | Pengajuan disetujui |
| Ditunda | Berjalan atau Dibatalkan | Pengajuan disetujui |
| Berjalan | Selesai | Serah terima disetujui |
| Selesai atau Dibatalkan | Berjalan | Pengajuan disetujui |

### 5.2 Kondisi dan progres

- **Terlambat:** proyek berjalan yang tenggatnya, atau tenggat rencana salah satu tugas terbukanya, sudah lewat.
- **Berisiko:** tidak terlambat, tetapi ada tugas Blocked, belum ada tugas, atau perkiraan selesainya melewati tenggat.
- **Sesuai jadwal:** selain itu.
- **Progres:** tugas Done dibagi seluruh tugas. Halaman proyek juga menampilkan progres menurut bobot.
- **Perkiraan jadwal:** tugas yang belum mulai baru bisa dimulai setelah semua yang ditunggunya selesai. Selisihnya memundurkan perkiraan, tanpa mengubah tanggal rencana.

### 5.3 Syarat serah terima

Semua tugas Done dan sudah diperiksa, semua risiko ditutup, semua feedback dibalas, dan tidak ada pengajuan lain yang menunggu.

### 5.4 Beban kerja

- Jam tugas dibagi rata ke hari kerja antara tanggal mulai dan tenggat.
- Hari kerja adalah Senin sampai Jumat di luar libur nasional.
- Tugas tanpa perkiraan jam tidak dihitung dan jumlahnya ditampilkan.
- Halaman Overview dan Task memakai ukuran lain: kelebihan beban bila punya 5 tugas aktif atau lebih. Dua ukuran ini perlu disatukan.

### 5.5 Membaca PRD

- Pembacaan berbasis aturan, tanpa AI.
- Isian berbentuk "Label: isi" atau tabel dua kolom.
- Tabel tugas berkolom Tahap, Tugas, Uraian, Peran, Hari; paling banyak 100 tugas; durasi yang tidak terbaca dianggap 5 hari.
- Angka yang bermakna ganda dikosongkan, tidak ditebak.

### 5.6 Waktu pengingat

| Pengingat | Ketentuan |
| --- | --- |
| Tenggat dekat | Sampai dua hari kerja sebelumnya |
| Tugas tanpa kabar | Setelah 7 hari, diulang tiap 7 hari |
| Tugas Blocked | Setelah 3 hari, ke Kepala ICT |
| Pengajuan menunggu | Tiap 3 hari |
| Anggaran | Saat mencapai 90% dan saat terlampaui |
| Rangkuman mingguan | Hari kerja pertama tiap minggu |

### 5.7 Tingkat risiko

Kemungkinan dikali dampak: 6 ke atas tinggi, 3 dan 4 sedang, di bawah itu rendah.

## 6. Antarmuka eksternal

| Antarmuka | Keterangan |
| --- | --- |
| Peramban | Halaman web responsif, mode terang dan gelap |
| PRD (.docx) | Maksimal 5 MB |
| Excel (.xlsx) | Impor maksimal 5 MB; kolom tugas: Tahap, Judul tugas, Deskripsi, Penanggung jawab, Mulai, Tenggat, Menunggu |
| GitHub REST API | Hanya membaca; token hanya dipakai untuk repo yang diizinkan |
| Server email (SMTP) | Mengirim ringkasan notifikasi |
| Perintah server | `akun:pengelola`, `pengingat:jalankan`, `notifikasi:email` |

## 7. Kamus data

| Tabel | Isi | Kolom utama |
| --- | --- | --- |
| units | Unit pengguna | name, sector |
| users | Akun | name, email, password, role, unit_id, manages_accounts, weekly_hours, disabled_at, muted_alerts |
| projects | Proyek | name, unit_id, manager_id, status, start_date, end_date, initial_end_date, budget, spent, github_repo, color |
| project_member | Anggota tim | project_id, user_id, duty |
| tasks | Tugas | project_id, assignee_id, phase, title, start_date, due_date, planned_due_date, weight, status, hours, priority |
| task_dependencies | Ketergantungan | task_id, depends_on_id |
| task_items | Checklist | task_id, text, done |
| task_files | Bukti | task_id, user_id, name, path, mime, size |
| task_logs | Riwayat dan catatan tugas | task_id, user_id, type, status, body |
| approvals | Pengajuan | project_id, type, old_value, new_value, reason, status, decided_by, note |
| budget_items | Rencana biaya | project_id, category, amount |
| expenses | Pengeluaran | project_id, category, amount, spent_on, note |
| risks | Risiko | project_id, owner_id, likelihood, impact, mitigation, status |
| documents | Dokumen | project_id, kind, name, url atau path |
| document_task | Kaitan dokumen dan tugas | document_id, task_id |
| events | Meeting dan acara | project_id, type, starts_at, ends_at, minutes, decisions |
| event_attendee | Peserta | event_id, user_id |
| feedback | Masukan | project_id, author_id, body, reply, handled_at |
| notices | Notifikasi | user_id, kind, title, url, read_at, emailed_at |
| project_logs | Riwayat proyek | project_id, user_id, kind, text |
| account_logs | Riwayat akun | user_id, text |
| settings | Pengaturan ruang kerja | key, value |

## 8. Kebutuhan non-fungsional

| Aspek | Kebutuhan |
| --- | --- |
| Keamanan | Kata sandi di-hash (bcrypt); minimal 8 karakter berisi huruf dan angka |
| Keamanan | Percobaan masuk dibatasi: 5 per menit per email dan alamat, 20 per 10 menit per akun |
| Keamanan | Sesi habis setelah 120 menit tidak aktif |
| Keamanan | Berkas unggahan diperiksa jenis dan isinya, disimpan di luar folder publik |
| Keandalan | Perubahan penting disimpan dalam transaksi database |
| Kesegaran data | Perubahan dari perangkat lain muncul dalam sekitar 15 detik |
| Skala sasaran | Puluhan pengguna bersamaan pada satu server |
| Kemudahan pakai | Responsif; keadaan disampaikan dengan teks selain warna |
| Aksesibilitas | Sasaran kontras WCAG AA (belum diaudit resmi) |
| Pemeliharaan | Perubahan diperiksa dengan test otomatis, TypeScript, dan Pint |

## 9. Batas masukan

| Hal | Batas |
| --- | --- |
| Bukti tugas | 10 MB per berkas, 5 per unggah, 50 per tugas |
| Dokumen proyek | 25 MB per berkas, 200 per proyek |
| Jenis berkas | jpg, jpeg, png, webp, pdf, docx, xlsx, pptx |
| Kiriman catatan, unggahan, feedback | 20 per menit per orang |
| Checklist | 30 per tugas |
| Feedback menunggu balasan | 10 per orang per proyek |
| Keputusan meeting | 30 per notulen |

## 10. Verifikasi

Proyek punya 274 test otomatis di 36 berkas. Pada 31 Desember 2026 semuanya lulus. Pemeriksaan TypeScript dan gaya kode lulus, dan `composer audit` serta `npm audit` tidak menemukan kerentanan pada pustaka.
