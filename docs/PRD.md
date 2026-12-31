# Product Requirements Document (PRD)

## Kalla ProjectX: web manajemen proyek Departemen ICT Kalla

| | |
| --- | --- |
| Versi dokumen | 1.0 |
| Tanggal | 31 Desember 2026 |
| Disusun oleh | [nama penyusun] |
| Pembimbing | [nama mentor] |
| Status | Draf untuk ditinjau pembimbing |
| Dokumen terkait | [SRS](SRS.md), [Arsitektur sistem](ARSITEKTUR.md) |

## 1. Ringkasan

Kalla ProjectX adalah aplikasi web untuk mengelola proyek Departemen ICT Kalla dari pengajuan sampai serah terima. Pimpinan melihat proyek mana yang terlambat, berisiko, atau melebihi anggaran. Project Manager menyusun dan menjalankan proyeknya. Staf ICT melihat tugasnya. Unit bisnis melihat proyek yang dibuat untuk unitnya dan memberi masukan.

Aplikasinya sudah dibangun dan bisa dijalankan. Versi sekarang adalah versi demo: nama unit bisnis memakai unit asli, sedangkan proyek, orang, dan angkanya fiktif.

## 2. Latar belakang dan masalah

Departemen ICT mengerjakan sistem dan infrastruktur untuk banyak unit bisnis sekaligus.

| Masalah | Akibat | Jawaban ProjectX |
| --- | --- | --- |
| Jadwal proyek dan tugas tiap orang sulit diketahui | Keterlambatan baru ketahuan di akhir | Timeline, kondisi proyek otomatis, dan perkiraan mundurnya jadwal |
| Tugas tidak terlacak | Pekerjaan terlewat, beban tidak merata | Satu penanggung jawab per tugas, papan kanban, dan hitungan beban kerja |
| Persetujuan berjalan lambat | Proyek menunggu keputusan | Pengajuan dan keputusan di aplikasi, dengan pengingat |
| Dokumen proyek tercecer | Sulit ditemukan saat dibutuhkan | Dokumen disimpan di proyek dan tugasnya |
| Unit pengguna tidak tahu perkembangannya | Masukan datang terlambat | Akses lihat saja untuk wakil unit, ditambah feedback |

## 3. Tujuan dan ukuran keberhasilan

Tujuan:

1. Semua informasi proyek ICT ada di satu tempat.
2. Pimpinan tahu proyek mana yang perlu ditangani tanpa harus bertanya.
3. Setiap orang tahu apa yang harus dikerjakan dan kapan tenggatnya.
4. Keputusan tercatat: siapa, kapan, dan alasannya.

Ukuran keberhasilan memakai empat KPI yang dihitung aplikasi di halaman Performance. Targetnya usulan pengembang dan perlu dikonfirmasi.

| KPI | Target usulan |
| --- | --- |
| Tugas selesai tepat waktu | minimal 90% |
| Tugas selesai dibanding rencana | minimal 95% |
| Proyek sesuai anggaran | minimal 95% |
| Lama persetujuan rata-rata | maksimal 3 hari |

## 4. Pengguna dan peran

| Peran (nama di aplikasi) | Siapa | Kebutuhan utama |
| --- | --- | --- |
| Kepala ICT | Pimpinan departemen | Melihat semua proyek dan memutuskan pengajuan |
| Project Manager | Staf ICT yang memimpin proyek | Menyusun tim dan tugas, menjaga jadwal dan anggaran |
| Member | Staf ICT pelaksana | Melihat tugasnya, memperbarui status, mengunggah bukti |
| User | Wakil unit bisnis | Melihat proyek untuk unitnya dan memberi feedback |

Izin **pengelola akun** terpisah dari peran dan bisa diberikan kepada siapa pun.

## 5. Ruang lingkup

### 5.1 Fitur yang sudah dibangun

| Modul | Isi | Prioritas |
| --- | --- | --- |
| Akun dan hak akses | Login, empat peran, pengelolaan akun dan unit, riwayat akun | Wajib |
| Proyek | Draf, unggah PRD, pengajuan, mulai proyek, tunda, batal, serah terima | Wajib |
| Unggah PRD | Berkas Word dibaca; data proyek dan daftar tugas terisi, lalu tugas dibagikan ke tim | Penting |
| Tugas | Board (kanban), List, Table, ketergantungan, checklist, bukti, catatan, pemeriksaan hasil | Wajib |
| Timeline | Jadwal semua proyek dan tugas, geser jadwal langsung di grafik | Wajib |
| Persetujuan | Proyek baru, perubahan jadwal, anggaran, dan status | Wajib |
| Anggaran | Rincian per kategori, pencatatan pengeluaran, kurva-S | Wajib |
| Risiko | Kemungkinan, dampak, penanganan, penanggung jawab | Penting |
| Tim dan beban kerja | Anggota tim, jam kerja per minggu, beban harian | Penting |
| Kalender dan meeting | Meeting, acara, notulen, keputusan menjadi tugas | Penting |
| Dokumen | Unggah atau tautan, dikaitkan ke tugas | Wajib |
| Feedback | Masukan per proyek dan balasannya | Penting |
| Notifikasi | Di aplikasi, ringkasan lewat email, pengingat otomatis | Wajib |
| Laporan | Siap cetak per proyek dan per unit, ekspor dan impor Excel | Penting |
| Performance | Empat KPI dengan tren 6 bulan | Penting |
| Pencarian | Proyek, tugas, orang, meeting, dokumen | Penting |
| Integrasi GitHub | Aktivitas repo proyek tampil di halaman proyek | Tambahan |

### 5.2 Di luar lingkup versi ini

SSO, notifikasi WhatsApp, aplikasi ponsel tersendiri, sinkronisasi kalender luar, dan pengajuan proyek langsung oleh unit bisnis.

## 6. Alur utama

### 6.1 Proyek dari pengajuan sampai selesai

1. Project Manager (atau Kepala ICT yang menunjuk Project Manager) membuat draf berisi nama dan unit pengguna.
2. Project Manager mengundang tim dan mengunggah PRD. Aplikasi mengisi data proyek dan membuat daftar tugas yang bisa dikoreksi.
3. Project Manager mengirim pengajuan beserta alasannya.
4. Kepala ICT menyetujui atau menolak. Penolakan wajib diberi catatan, dan drafnya bisa diperbaiki lalu diajukan lagi.
5. Setelah disetujui, proyek masuk masa persiapan. Dokumen SRS dan Arsitektur wajib ditambahkan.
6. Project Manager memulai proyek. Kepala ICT dan penanggung jawab tugas diberi tahu.
7. Setelah semua tugas selesai dan diperiksa, risiko ditutup, dan feedback dijawab, Project Manager mengajukan serah terima.
8. Kepala ICT menyetujui. Proyek berstatus selesai.

### 6.2 Keseharian anggota tim

1. Membuka Dashboard atau Task dan melihat tugas yang perlu dikerjakan lebih dulu.
2. Mengubah status tugas, misalnya menyeret kartu di Board. Status Blocked wajib diberi alasan.
3. Mengunggah bukti atau menulis catatan, bisa menyebut orang dengan @.
4. Project Manager menerima hasilnya atau mengembalikannya untuk direvisi.

### 6.3 Perubahan jadwal

1. Project Manager mengajukan tenggat baru beserta alasan.
2. Kepala ICT membandingkan tenggat lama dan baru, lalu memutuskan.
3. Bila disetujui, tenggat proyek dan tugas yang belum selesai mundur otomatis, dan tim diberi tahu.

## 7. Prinsip pengalaman pengguna

- Memakai KALLA Design System, dengan mode terang dan gelap.
- Halaman menampilkan informasi penting langsung; rincian ada di halaman per bagian.
- Warna punya arti tetap: hijau selesai, biru dikerjakan, emas terhambat, merah terlambat, abu-abu belum mulai.
- Keadaan tidak hanya disampaikan lewat warna, tetapi juga teks.
- Bisa dipakai di laptop dan ponsel.

## 8. Asumsi, batasan, dan risiko

| Jenis | Isi |
| --- | --- |
| Asumsi | Akun dibuat pengelola, tidak ada pendaftaran sendiri |
| Asumsi | Pemakai satu departemen beserta wakil unit, puluhan orang bersamaan |
| Batasan | Dibangun dengan Laravel, React, dan MySQL |
| Batasan | Data demo fiktif; belum pernah dipakai dengan data asli |
| Risiko | Data jadi tidak akurat bila status tugas jarang diperbarui. Ditangani dengan pengingat kabar tiap 7 hari |
| Risiko | Format PRD yang berbeda dari templat tidak terbaca. Tersedia templat PRD dan tugas bisa ditambah manual |
| Risiko | Daftar hari libur baru terisi untuk 2026 dan 2027 dan harus ditambah tiap tahun |

## 9. Rencana pengembangan

| Tahap | Isi |
| --- | --- |
| Sebelum dipakai nyata | Matikan mode demo, siapkan server, penjadwal tugas, email, dan cadangan data (lihat Arsitektur) |
| Berikutnya | Satukan ukuran "kelebihan beban", putuskan siapa yang boleh membaca catatan tugas |
| Usulan | Gantt chart untuk Project Manager: garis ketergantungan dan geser jadwal beserta tugas penerusnya |
| Jangka panjang | SSO, WhatsApp, aplikasi ponsel, integrasi kalender |

## 10. Pertanyaan yang perlu dikonfirmasi

1. Apakah target keempat KPI di Bab 3 sudah sesuai?
2. Apakah tujuh kategori biaya (tenaga kerja, material, peralatan, jasa dan vendor, perizinan, operasional, lain-lain) sesuai format Kalla?
3. Siapa yang memutuskan pengajuan saat Kepala ICT berhalangan?
4. Apakah serah terima cukup disetujui Kepala ICT, atau juga oleh unit penggunanya?
5. Apakah wakil unit boleh membaca catatan internal pada tugas?
6. Di mana aplikasi akan di-hosting, dan adakah kebijakan keamanan data yang harus dipenuhi?

## 11. Istilah

| Istilah | Arti |
| --- | --- |
| Unit pengguna | Unit bisnis yang akan memakai hasil proyek |
| Draf | Proyek yang masih disiapkan dan belum diajukan |
| Persiapan | Proyek sudah disetujui tetapi belum dimulai |
| Serah terima | Penutupan proyek yang disetujui Kepala ICT |
| Bukti | Berkas hasil kerja yang diunggah pada tugas |
| Kurva-S | Grafik rencana, pekerjaan selesai, dan biaya terpakai sepanjang proyek |
| WITA | Waktu Indonesia Tengah |
