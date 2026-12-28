# PRODUCT REQUIREMENTS DOCUMENT (PRD)

## ProjectX

**STATUS: DRAFT SEMENTARA**

| | |
| --- | --- |
| **Nama Produk** | ProjectX – Web Manajemen Proyek Kalla Group |
| **Versi Dokumen** | v0.1 (Draft Sementara) |
| **Disusun oleh** | Belum ditentukan, lihat Bab 12 (Pengembang) |
| **Untuk** | Kalla Group (Klien) |
| **Tanggal** | 24 Desember 2026 |
| **Dokumen Terkait** | [Spesifikasi Desain ProjectX – 24 Desember 2026](superpowers/specs/2026-12-24-projectx-design.md) |

---

# 1. Ringkasan Produk (Overview)

Kalla Group menjalankan berbagai jenis proyek di banyak unit bisnis dan departemen. Saat ini timeline proyek dan tugas setiap individu di dalamnya sulit diketahui. Akibatnya pimpinan sulit memantau perkembangan, tugas tidak terlacak, persetujuan berjalan lambat, dan dokumen proyek tercecer.

ProjectX adalah aplikasi web yang memusatkan pengelolaan proyek seluruh grup dalam satu tempat. Aplikasi ini mencakup ringkasan untuk pimpinan, timeline proyek, tugas per individu, tim, kalender meeting dan event, persetujuan, dokumen, serta feedback. Siklus yang ditangani dimulai dari pengajuan proyek baru sampai proyek selesai. Tahap pertama berupa demo yang berfungsi penuh untuk direksi, sebagai dasar keputusan apakah ProjectX dilanjutkan.

# 2. Tujuan & Sasaran (Goals)

- Memusatkan informasi proyek dari seluruh unit bisnis dan departemen Kalla Group dalam satu sistem.
- Memberikan transparansi kepada pimpinan mengenai proyek yang terlambat, berisiko, atau melebihi anggaran.
- Memperjelas siapa mengerjakan apa dan kapan tenggatnya, di setiap proyek.
- Mempercepat persetujuan proyek baru serta perubahan jadwal, anggaran, dan status proyek.
- Mengurangi dokumen proyek yang tercecer.
- Menyediakan dasar bagi direksi untuk memutuskan kelanjutan ProjectX.

# 3. Pengguna & Peran (Users & Roles)

- **Direksi :** melihat semua proyek di seluruh unit, memberi feedback, mengambil keputusan akhir atas proyek baru, memutuskan perubahan status proyek dan perubahan anggaran di atas batas, serta membuat acara umum.
- **Kepala Unit :** melihat proyek di unitnya, mengajukan proyek baru, memeriksa proyek baru dari Manajer Proyek, memutuskan perubahan jadwal dan anggaran, mengganti Manajer Proyek, membuat acara, dan memberi feedback.
- **Manajer Proyek :** mengelola tugas, tim, dokumen, anggaran, risiko, dan acara pada proyeknya, menindaklanjuti feedback, serta mengajukan proyek baru dan perubahan jadwal, anggaran, atau status proyek.
- **Anggota :** melihat proyek yang diikuti, memperbarui status tugasnya sendiri, dan memberi feedback.
- **Pemantau :** melihat progres semua proyek dan memberi feedback, tanpa hak mengubah data lain.

Izin **Pengelola akun** terpisah dari peran dan bisa diberikan kepada siapa pun, misalnya staf ICT.

# 4. Ruang Lingkup (Scope)

## 4.1 Termasuk (MVP)

- Login dan hak akses berdasarkan lima peran.
- Pengelolaan akun dan unit.
- Ringkasan kondisi semua proyek per unit.
- Pengelolaan proyek, timeline, dan tugas per individu.
- Pengelolaan tim proyek.
- Kalender yang memuat meeting, event, dan tenggat tugas.
- Persetujuan proyek baru serta perubahan jadwal, anggaran, dan status proyek.
- Dokumen proyek, diunggah atau berupa tautan.
- Template proyek berisi tugas, pembagian anggaran, dan risiko.
- Ekspor Excel, serta impor tugas dan pengeluaran dari Excel.
- Pencarian di semua proyek, tugas, orang, meeting, dan dokumen.
- Halaman detail tugas dengan unggah bukti, dokumen terkait, catatan, dan riwayat.
- Feedback pada proyek.
- Notifikasi di dalam aplikasi.
- Laporan siap cetak per proyek dan rekap unit.
- Notulen meeting dan tindak lanjutnya menjadi tugas.
- Riwayat perubahan proyek.
- Rincian anggaran per kategori, pencatatan pengeluaran, dan kurva-S.
- Ketergantungan antar tugas dan perkiraan mundurnya jadwal.
- Daftar risiko per proyek.
- Data contoh dan mode demo untuk presentasi.

## 4.2 Di Luar Lingkup Awal / Fase Lanjutan

Notifikasi lewat email atau WhatsApp, SSO, aplikasi ponsel, dan integrasi kalender luar ditunda. Rinciannya ada di Bab 11.

# 5. Asumsi & Batasan (Assumptions & Constraints)

- **Batasan:** tahap ini adalah demo untuk direksi dan diminta siap secepatnya.
- **Batasan:** nama unit memakai unit asli, sedangkan proyek, orang, dan angka seluruhnya fiktif dan diberi label "Data contoh".
- **Batasan:** aplikasi memakai database dan login sungguhan, sesuai pilihan klien.
- **Batasan:** aplikasi dibangun dengan Laravel, React, dan MySQL, sesuai pilihan klien.
- **Batasan:** tampilan memakai KALLA Design System yang sudah dibuat klien, dalam mode gelap dan terang.
- **Asumsi pengembang:** saat demo, aplikasi berjalan di laptop presenter dengan MySQL dari Laragon, sehingga bisa dipakai tanpa internet.
- **Asumsi pengembang:** dokumen boleh diunggah ke ProjectX atau berupa tautan ke penyimpanan yang sudah ada.
- **Asumsi pengembang:** susunan kolom Excel dibuat umum karena contoh berkas Kalla belum diterima. Proyek baru tidak bisa diimpor karena harus lewat persetujuan.
- **Asumsi pengembang:** akun dibuat oleh pengelola akun dan tidak ada pendaftaran mandiri.
- **Asumsi pengembang:** pengeluaran dicatat manual oleh Manajer Proyek, dan realisasi dihitung dari catatan itu. Kategori biayanya umum karena format biaya Kalla belum diterima.
- **Asumsi pengembang:** tampilan diutamakan untuk laptop dan proyektor. Tugas dan kalender tetap nyaman di ponsel.
- **Asumsi pengembang:** prioritas di Bab 6 ditetapkan pengembang berdasarkan alur demo dan perlu dikonfirmasi klien.
- **Potensi biaya:** hosting dan database terkelola bila aplikasi dibuka secara online.

# 6. Kebutuhan Fungsional (Functional Requirements)

## 6.1 Semua Peran — Autentikasi

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **AUTH-1** | Pengguna dapat masuk dengan email dan kata sandi serta keluar dari sistem. | **Wajib** |
| **AUTH-2** | Sistem membatasi data dan tindakan sesuai peran pengguna, dan memeriksanya di server. | **Wajib** |
| **AUTH-3** | Sistem menampilkan tombol masuk cepat per peran bila mode demo aktif. | **Wajib** |

## 6.2 Semua Peran — Ringkasan

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **RKS-1** | Sistem menampilkan jumlah proyek terlambat, proyek melebihi anggaran, dan pengajuan yang menunggu persetujuan. | **Wajib** |
| **RKS-2** | Sistem menampilkan daftar proyek yang perlu perhatian beserta lama keterlambatan, progres, dan manajernya. | **Wajib** |
| **RKS-3** | Sistem menampilkan garis waktu semua proyek yang dikelompokkan per unit dan dapat disaring menurut unit atau sektor. | **Wajib** |
| **RKS-4** | Pengguna dapat membuka detail proyek langsung dari Ringkasan. | **Wajib** |
| **RKS-5** | Sistem membandingkan tugas selesai dengan rencana hari ini, dan realisasi dengan anggaran, per sektor, unit, dan proyek. | **Wajib** |
| **RKS-6** | Pengguna dapat menyaring seluruh Ringkasan dengan mengeklik kondisi, sektor, atau unit. | **Wajib** |
| **RKS-7** | Sistem menampilkan jumlah tugas yang jatuh tempo per minggu beserta tugas yang terhambat dan lewat tenggat. | **Penting** |
| **RKS-8** | Pengguna dapat melihat alasan hambatan dan memberi feedback tanpa meninggalkan Ringkasan. | **Penting** |
| **RKS-9** | Sistem menampilkan beban tugas per orang minggu ini dan agenda 5 hari ke depan. | **Penting** |

## 6.3 Manajer Proyek — Manajemen Proyek

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **PRJ-1** | Pengguna dapat melihat daftar proyek sesuai hak aksesnya. | **Wajib** |
| **PRJ-2** | Pengguna dapat menyaring proyek berdasarkan unit, sektor, dan kondisi. | **Penting** |
| **PRJ-3** | Sistem menampilkan kondisi, progres, jadwal, anggaran, realisasi, dan manajer pada detail proyek. | **Wajib** |
| **PRJ-4** | Sistem menampilkan timeline tugas per tahap dengan penanggung jawab, garis hari ini, dan tenggat proyek. | **Wajib** |
| **PRJ-5** | Sistem menghitung progres dari jumlah tugas selesai dibagi seluruh tugas. Di halaman dan laporan proyek juga tampil progres menurut lama tugas, supaya tugas yang panjang lebih berarti daripada yang singkat. | **Wajib** |
| **PRJ-6** | Sistem menandai proyek terlambat bila tenggat proyek atau tenggat rencana salah satu tugas yang belum selesai sudah lewat. Menggeser tenggat tugas tidak menghapus keterlambatan. Tenggat rencana hanya berubah lewat perubahan jadwal yang disetujui. | **Wajib** |
| **PRJ-7** | Sistem menandai proyek berisiko bila tidak terlambat tetapi memiliki tugas terhambat, atau berjalan tanpa tugas. | **Wajib** |
| **PRJ-8** | Sistem memperbarui realisasi anggaran setiap kali pengeluaran dicatat, diubah, atau dihapus. | **Penting** |
| **PRJ-9** | Manajer Proyek mengajukan serah terima untuk menutup proyek, dan Kepala Unit yang memutuskan (Direksi bila unitnya belum punya Kepala Unit). Syaratnya semua tugas selesai dan sudah diperiksa, risiko ditutup, feedback dijawab, dan tidak ada pengajuan lain. Biaya akhir dan jumlah tugas tanpa bukti ikut ditampilkan. | **Penting** |
| **PRJ-10** | Sistem menampilkan kondisi, angka utama, timeline per tahap, kurva-S, rincian anggaran, tugas, meeting, tim, risiko, feedback, dokumen, dan riwayat proyek dalam satu halaman ringkasan. | **Wajib** |
| **PRJ-11** | Pengguna dapat membuka halaman detail untuk timeline, tugas, meeting, tim, anggaran, risiko, dokumen, feedback, dan riwayat dari ringkasan proyek. | **Wajib** |
| **PRJ-12** | Sistem menampilkan daftar proyek sebagai kartu berisi kondisi, progres, tiga tugas terdekat, tim, meeting berikutnya, anggaran, dan tindak lanjut. Pengguna dapat beralih ke tampilan tabel. | **Penting** |
| **PRJ-13** | Sistem menampilkan batang progres tugas yang terpotong per tugas. Warna potongan mengikuti keadaan tugas, dan saat disorot potongan menampilkan nama, tahap, keadaan, dan tenggat tugas itu. | **Penting** |
| **PRJ-14** | Kepala Unit dapat mengganti Manajer Proyek pada proyek di unitnya. Manajer sebelumnya tetap menjadi anggota tim. | **Wajib** |
| **PRJ-15** | Selama proyek ditunda, selesai, atau dibatalkan, tugas, tim, meeting, dokumen, risiko, dan pengeluarannya tidak dapat diubah. Tenggat tidak ikut bergeser, tetapi tenggat baru bisa ikut diajukan saat proyek dilanjutkan. | **Wajib** |
| **PRJ-16** | Sistem mencatat riwayat proyek: siapa mengubah apa dan kapan, untuk pengajuan, status, anggaran, risiko, tugas, meeting, tim, dokumen, dan feedback. Riwayat dapat disaring per jenis dan tidak dapat diubah lewat aplikasi. | **Wajib** |
| **PRJ-17** | Manajer Proyek dan Kepala Unit dapat memilih template saat mengajukan proyek. Setelah disetujui, tugas, pembagian anggaran, dan risikonya dibuat otomatis, dan jadwalnya menyesuaikan lama proyek. | **Wajib** |
| **PRJ-18** | Manajer Proyek dan Kepala Unit dapat menyimpan susunan proyek sebagai template untuk unitnya. Orang, status, dan nilai rupiah tidak ikut disimpan. | **Penting** |
| **PRJ-19** | Manajer Proyek dapat memakai template pada proyek yang disiapkan atau berjalan dan belum punya tugas. | **Penting** |
| **PRJ-20** | Template unit hanya terlihat oleh unit itu, dan hanya bisa dihapus pembuatnya atau Kepala Unit. Template bawaan tersedia untuk semua unit dan tidak bisa dihapus. | **Wajib** |
| **PRJ-21** | Proyek baru yang disetujui masuk masa persiapan. Tugas, tim, rincian anggaran, risiko, meeting, dan dokumennya bisa disusun, tetapi status tugas dan pengeluaran belum bisa dicatat, dan tugasnya belum muncul di halaman Tugas. | **Wajib** |
| **PRJ-22** | Manajer Proyek mengajukan rencananya, dan Kepala Unit memutuskan apakah proyek mulai berjalan. Rencana ditolak sistem bila belum ada tugas atau ada tugas yang sudah lewat tenggat. Sejak disetujui, tenggat rencana dikunci dan penanggung jawab diberi tahu. | **Wajib** |

## 6.4 Manajer Proyek & Anggota — Manajemen Tugas

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **TGS-1** | Manajer Proyek dapat menambah, mengubah, dan menghapus tugas pada proyeknya. | **Wajib** |
| **TGS-2** | Setiap tugas memiliki satu penanggung jawab, tahap, tanggal mulai, tenggat, dan status. | **Wajib** |
| **TGS-3** | Anggota dapat mengubah status tugasnya sendiri menjadi "Belum mulai", "Berjalan", "Terhambat", atau "Selesai". | **Wajib** |
| **TGS-4** | Sistem mewajibkan alasan bila tugas ditandai "Terhambat". | **Wajib** |
| **TGS-5** | Sistem menampilkan tugas per individu dari semua proyek yang boleh dilihat pengguna. | **Wajib** |
| **TGS-6** | Sistem menandai individu yang kelebihan beban, yaitu memiliki 5 atau lebih tugas aktif pada minggu berjalan. | **Penting** |
| **TGS-7** | Sistem menolak tenggat tugas yang melewati tenggat proyek. | **Wajib** |
| **TGS-8** | Setiap tugas memiliki halaman detail yang bisa dibuka dari semua daftar tugas, berisi deskripsi, status, tenggat, penanggung jawab, dan tugas lain di tahap yang sama. | **Wajib** |
| **TGS-9** | Penanggung jawab dan Manajer Proyek dapat mengunggah bukti berupa foto, PDF, Word, Excel, atau PowerPoint, paling besar 10 MB per berkas dan 5 berkas sekali unggah. | **Wajib** |
| **TGS-10** | Bukti hanya bisa dibuka oleh pengguna yang boleh melihat proyeknya, dan hanya bisa dihapus oleh pengunggahnya atau Manajer Proyek. | **Wajib** |
| **TGS-11** | Semua yang dapat melihat proyek dapat menulis catatan pada tugas. | **Penting** |
| **TGS-12** | Sistem mencatat riwayat tugas: perubahan status, bukti yang diunggah atau dihapus, serta perubahan penanggung jawab dan jadwal. | **Penting** |
| **TGS-13** | Manajer Proyek dapat menentukan tugas lain yang harus selesai lebih dulu. Sistem menolak tugas yang saling menunggu. | **Wajib** |
| **TGS-14** | Tugas yang masih menunggu tidak dapat ditandai "Berjalan" atau "Selesai". | **Wajib** |
| **TGS-15** | Sistem memperkirakan mundurnya setiap tugas yang menunggu tugas terlambat, dan perkiraan selesai proyek bila melewati tenggat. Tanggal rencananya tidak ikut berubah. | **Wajib** |
| **TGS-16** | Sistem memberi tahu penanggung jawab saat semua tugas yang ditunggunya selesai. | **Penting** |
| **TGS-17** | Manajer Proyek dapat mengimpor tugas dari Excel. Sistem menyebutkan baris yang salah, menyimpan semuanya atau tidak sama sekali, dan melewati tugas yang sudah ada. | **Wajib** |
| **TGS-18** | Tugas yang ditandai selesai langsung dihitung dalam progres. Sistem memberi tahu Manajer Proyek beserta jumlah buktinya. | **Wajib** |
| **TGS-19** | Manajer Proyek dapat mengembalikan tugas selesai milik orang lain dengan alasan. Tugas kembali "Berjalan" dan alasannya tampil sampai tugas itu selesai lagi. | **Wajib** |
| **TGS-20** | Perubahan status dapat diurungkan langsung setelah disimpan. Tugas sendiri yang selesai dalam 7 hari terakhir tetap terlihat di halaman Tugas. | **Penting** |
| **TGS-21** | Saat tugas selesai dibuka lagi, sistem memberi tahu penanggung jawab tugas yang menunggunya. Status tugas yang menunggu tidak diubah. | **Penting** |
| **TGS-22** | Sistem memperingatkan bila tugas dijadwalkan mulai sebelum tugas yang ditunggunya jatuh tempo, tanpa menolaknya. | **Penting** |
| **TGS-23** | Halaman Tugas mengelompokkan tugas sendiri menurut yang perlu dikerjakan lebih dulu, serta menyediakan pencarian dan saringan untuk tugas tim dengan orang yang tugasnya bermasalah di urutan teratas. | **Penting** |
| **TGS-24** | Manajer Proyek menandai hasil tugas timnya sudah diterima. Tugas yang belum diperiksa terkumpul di halaman Tugas. Pemeriksaan tidak menahan progres. | **Wajib** |
| **TGS-25** | Sistem menampilkan berapa hari tenggat tugas mundur dari rencananya, dan berapa hari tugas yang berjalan tidak dikabarkan. | **Penting** |

## 6.5 Manajer Proyek — Manajemen Tim

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **TIM-1** | Pengguna dapat melihat anggota tim proyek dan jumlah tugas masing-masing. | **Wajib** |
| **TIM-2** | Manajer Proyek dapat menambah dan mengeluarkan anggota tim. | **Wajib** |
| **TIM-3** | Sistem menolak pengeluaran anggota yang masih memegang tugas belum selesai. | **Wajib** |
| **TIM-4** | Manajer Proyek dapat mengisi peran tiap anggota, yang berlaku untuk proyek itu saja. | **Penting** |
| **TIM-5** | Sistem menampilkan tugas yang sedang dikerjakan tiap anggota beserta tenggat dan hambatannya. | **Penting** |
| **TIM-6** | Pengguna dapat melihat tim dari Ringkasan, daftar Proyek, dan ringkasan proyek. | **Penting** |

## 6.6 Semua Peran — Kalender & Meeting

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **KAL-1** | Sistem menampilkan meeting, event, dan tenggat tugas dalam kalender bulanan. | **Wajib** |
| **KAL-2** | Direksi, Kepala Unit, dan Manajer Proyek dapat membuat meeting atau event sesuai kewenangannya. | **Wajib** |
| **KAL-3** | Setiap acara memuat judul, jenis, waktu, lokasi, dan peserta. | **Wajib** |
| **KAL-4** | Setiap proyek memiliki jadwal meeting sendiri berisi yang akan datang dan yang sudah lewat. | **Wajib** |
| **KAL-5** | Manajer Proyek dan Kepala Unit dapat menjadwalkan meeting langsung dari halaman proyek, dan meeting itu juga tampil di kalender. | **Wajib** |
| **KAL-6** | Pembuat acara dapat mengubah judul, waktu, lokasi, dan peserta, atau menghapusnya. Acara proyek hanya bisa diubah atau dihapus selama proyek berjalan. Bila pembuatnya tidak lagi boleh menjadwalkan di proyek itu, manajer yang sekarang mengambil alih acaranya. | **Wajib** |
| **KAL-7** | Manajer Proyek dan Kepala Unit dapat menulis notulen meeting proyek sejak meeting dimulai, berisi ringkasan pembahasan dan daftar keputusan. Bila orang lain sudah menyimpan lebih dulu, sistem menolak tulisan yang akan menimpanya. | **Wajib** |
| **KAL-8** | Manajer Proyek dapat menjadikan keputusan meeting sebagai tugas dengan penanggung jawab dan tenggat. Halaman meeting menampilkan status tugas dari tiap keputusan. | **Wajib** |
| **KAL-9** | Meeting yang sudah memiliki notulen tidak dapat dihapus. | **Penting** |

## 6.7 Direksi & Kepala Unit — Persetujuan

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **APR-1** | Kepala Unit dan Manajer Proyek dapat mengajukan proyek baru. | **Wajib** |
| **APR-2** | Proyek baru dari Manajer Proyek diputuskan Kepala Unit lebih dulu, lalu Direksi. Proyek baru dari Kepala Unit langsung ke Direksi. Bila unitnya belum punya Kepala Unit, semua pengajuannya langsung ke Direksi. | **Wajib** |
| **APR-3** | Manajer Proyek dapat mengajukan perubahan jadwal, anggaran, atau status proyek disertai alasan. | **Wajib** |
| **APR-4** | Kepala Unit dapat menyetujui atau menolak perubahan jadwal di unitnya. Bila tenggat baru lebih dari 10% lama proyek setelah tenggat awal, Direksi mengambil keputusan akhir. Batas dihitung dari tenggat awal, dan persentasenya dapat diatur. Perubahan jadwal dan anggaran hanya bisa disetujui selama proyek disiapkan atau berjalan. | **Wajib** |
| **APR-5** | Sistem memperbarui jadwal proyek dan tugas yang belum selesai segera setelah perubahan jadwal disetujui. | **Wajib** |
| **APR-6** | Sistem mewajibkan catatan pada setiap penolakan. | **Wajib** |
| **APR-7** | Sistem menampilkan riwayat pengajuan beserta nilai lama, nilai baru, pemutus, dan waktunya. | **Wajib** |
| **APR-8** | Perubahan anggaran diputuskan Kepala Unit. Bila anggaran baru lebih dari 10% di atas anggaran awal proyek, Direksi mengambil keputusan akhir. Batas dihitung dari anggaran awal, sehingga beberapa kenaikan kecil tetap terjumlah, dan persentasenya dapat diatur. | **Wajib** |
| **APR-9** | Sistem menolak anggaran baru yang lebih kecil dari realisasi. | **Wajib** |
| **APR-10** | Pengaju tidak dapat memutuskan pengajuannya sendiri. Bila pengajunya Kepala Unit, Direksi yang memutuskan. | **Wajib** |
| **APR-11** | Pengaju dapat menarik pengajuan yang belum diputuskan. | **Wajib** |
| **APR-12** | Proyek baru yang ditolak atau ditarik dapat diperbaiki dan diajukan ulang. Catatan penolakan terlihat di halaman proyek. | **Wajib** |
| **APR-13** | Direksi memutuskan pengajuan untuk menunda, melanjutkan, membatalkan, atau membuka lagi proyek. Saat melanjutkan, tenggat baru bisa ikut diajukan. Bila proyek dibatalkan, pengajuan lain yang masih menunggu ikut ditarik. | **Wajib** |
| **APR-14** | Sistem menampilkan realisasi, progres, dan lama menunggu pada setiap pengajuan yang perlu diputuskan. | **Penting** |
| **APR-15** | Sistem menolak persetujuan proyek baru yang tenggatnya sudah lewat selama menunggu. | **Penting** |

## 6.8 Manajer Proyek — Dokumen

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **DOK-1** | Pengguna dapat melihat daftar dokumen proyek dan membukanya. | **Wajib** |
| **DOK-2** | Manajer Proyek dapat mengunggah dokumen atau menambah tautannya, dan menghapusnya. | **Wajib** |
| **DOK-3** | Penanggung jawab dan Manajer Proyek dapat mengaitkan dokumen proyek dengan tugas, atau menambah dokumen baru dari halaman tugas. Melepas dokumen dari tugas tidak menghapusnya dari proyek. | **Penting** |
| **DOK-4** | Dokumen yang diunggah berupa foto, PDF, Word, Excel, atau PowerPoint, paling besar 25 MB, dan hanya bisa dibuka oleh pengguna yang boleh melihat proyeknya. | **Wajib** |

## 6.9 Semua Peran — Feedback

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **FDB-1** | Pengguna dapat menulis feedback pada proyek yang boleh dilihatnya. | **Wajib** |
| **FDB-2** | Sistem menampilkan feedback beserta penulis, peran, dan waktunya, dengan yang terbaru di atas. | **Wajib** |
| **FDB-3** | Manajer Proyek dapat menandai feedback sudah ditindaklanjuti dengan jawaban singkat. Sistem menampilkan jumlah feedback yang belum ditindaklanjuti. | **Wajib** |

## 6.10 Direksi — Mode Demo

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **DEMO-1** | Sistem menampilkan label "Data contoh" di setiap layar. | **Wajib** |
| **DEMO-2** | Direksi dapat mengembalikan data contoh ke kondisi awal saat mode demo aktif. | **Penting** |

## 6.11 Semua Peran — Notifikasi

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **NTF-1** | Sistem memberi tahu pemutus saat ada pengajuan yang menunggu, mengingatkannya setiap 3 hari selama belum diputuskan, dan memberi tahu pengaju saat pengajuannya diputuskan. Kepala Unit juga dikabari tentang pengajuan status dan keputusan Direksi di unitnya. | **Wajib** |
| **NTF-2** | Sistem memberi tahu penanggung jawab tentang tugas baru, tugas yang tenggatnya paling lama dua hari lagi, dan tugas yang lewat tenggat. Pengingat tenggat ditandai sudah dibaca saat tugasnya selesai. | **Wajib** |
| **NTF-3** | Sistem memberi tahu pengguna yang bersangkutan tentang undangan dan perubahan meeting, notulen, tugas terhambat, catatan tugas, perubahan tim, dan feedback. | **Penting** |
| **NTF-4** | Sistem menampilkan jumlah notifikasi yang belum dibaca di menu. Pengguna dapat membuka halaman terkait dari notifikasi dan menandai semuanya sudah dibaca. | **Wajib** |
| **NTF-5** | Sistem memberi tahu penanggung jawab saat tugasnya diubah jadwalnya, dialihkan, dikembalikan, dibuka lagi, atau dihapus. | **Wajib** |
| **NTF-6** | Sistem memberi tahu Manajer Proyek saat tugas timnya selesai, terhambat, tidak lagi terhambat, atau lewat tenggat. | **Wajib** |
| **NTF-7** | Catatan tugas dikabarkan kepada penanggung jawab, Manajer Proyek, dan semua yang pernah menulis catatan di tugas itu. | **Penting** |
| **NTF-8** | Tugas yang terhambat 3 hari dikabarkan ke Kepala Unit, dan yang terhambat 7 hari ke Direksi. Lama harinya dapat diatur. | **Wajib** |
| **NTF-9** | Sistem memberi tahu Manajer Proyek dan Kepala Unit saat anggaran terpakai mencapai 90%, dan juga Direksi saat anggaran terlewati. Pengeluarannya tetap tercatat. | **Wajib** |
| **NTF-10** | Sistem memberi tahu penanggung jawab saat orang lain mengubah status tugasnya, dan mengingatkannya setiap 7 hari bila tugas yang berjalan tidak dikabarkan. | **Penting** |
| **NTF-11** | Direksi diberi tahu saat proyek selesai diserahterimakan. | **Penting** |

## 6.12 Semua Peran — Laporan

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **LPR-1** | Pengguna dapat mencetak laporan proyek yang boleh dilihatnya atau menyimpannya sebagai PDF. Isinya angka utama, tahap, tugas yang perlu perhatian, risiko, pengajuan yang menunggu, keputusan meeting terakhir, dan kejadian terakhir. | **Wajib** |
| **LPR-2** | Pengguna dapat mencetak rekap proyek berjalan untuk semua unit yang boleh dilihatnya atau satu unit saja. | **Wajib** |
| **LPR-3** | Laporan mencantumkan waktu pembuatan, pembuatnya, dan keterangan bila memakai data contoh. | **Penting** |
| **LPR-4** | Pengguna dapat mengekspor daftar proyek sesuai saringan yang aktif, atau satu proyek lengkap, ke Excel. | **Wajib** |

## 6.13 Manajer Proyek — Anggaran dan Pengeluaran

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **ANG-1** | Manajer Proyek dapat membagi anggaran proyek ke kategori: tenaga kerja, material, peralatan, jasa dan vendor, perizinan, operasional, dan lain-lain. | **Wajib** |
| **ANG-2** | Sistem menolak rincian yang jumlahnya melebihi anggaran proyek, dan menolak anggaran baru yang lebih kecil dari jumlah rinciannya. | **Wajib** |
| **ANG-3** | Manajer Proyek dapat mencatat, mengubah, dan menghapus pengeluaran berisi keperluan, kategori, tanggal, dan jumlah. Realisasi proyek selalu sama dengan jumlah semua pengeluaran. | **Wajib** |
| **ANG-4** | Sistem membandingkan pengeluaran dengan rencana per kategori dan menandai kategori yang melebihi rencananya. | **Wajib** |
| **ANG-5** | Sistem menampilkan kurva-S: rencana pekerjaan, pekerjaan selesai, dan anggaran terpakai dalam persen dari awal proyek sampai hari ini, beserta angkanya per tanggal. Setiap tugas dihitung menurut lama rencananya. | **Wajib** |
| **ANG-6** | Manajer Proyek dapat mengimpor pengeluaran dari Excel dengan aturan yang sama seperti impor tugas. Realisasi dihitung ulang setelahnya. | **Wajib** |

## 6.14 Manajer Proyek — Risiko

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **RSK-1** | Manajer Proyek dapat mencatat risiko berisi kemungkinan, dampak, cara menangani, dan penanggung jawab dari tim proyek. | **Wajib** |
| **RSK-2** | Sistem menghitung tingkat risiko dari kemungkinan dikali dampak, masing-masing bernilai 1 sampai 3: tinggi mulai 6, sedang mulai 3, selebihnya rendah. | **Wajib** |
| **RSK-3** | Manajer Proyek dapat menandai risiko sudah terjadi, menutupnya, atau membukanya lagi. | **Wajib** |
| **RSK-4** | Sistem menampilkan jumlah risiko tinggi yang belum ditutup pada kondisi proyek dan menampilkan risiko di laporan proyek. | **Penting** |
| **RSK-5** | Sistem memberi tahu penanggung jawab saat ia ditunjuk, dan menolak mengeluarkannya dari tim selama risikonya belum ditutup. | **Penting** |

## 6.15 Semua Peran — Pencarian

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **CRI-1** | Pengguna dapat mencari proyek, tugas, orang, meeting, dan dokumen dari satu kolom pencarian di semua layar. | **Wajib** |
| **CRI-2** | Hasil pencarian hanya berasal dari proyek dan acara yang boleh dilihat pengguna. | **Wajib** |

## 6.16 Semua Peran — Kinerja

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **KIN-1** | Sistem menampilkan empat KPI dibanding targetnya: tugas selesai tepat waktu, tugas selesai dibanding rencana, proyek sesuai anggaran, dan rata-rata lama persetujuan. Tenggat tugas yang sudah selesai tidak bisa diubah, supaya ketepatan waktunya tetap. | **Wajib** |
| **KIN-2** | Tugas yang lewat tenggat dan belum selesai dihitung tidak tepat waktu. KPI tanpa data tidak dinilai. | **Wajib** |
| **KIN-3** | Sistem menampilkan tren tugas tepat waktu selama 6 bulan terakhir, menurut bulan tenggatnya. | **Penting** |
| **KIN-4** | Sistem menampilkan kinerja per unit, atau per proyek bila hanya satu unit, dengan yang terjauh dari target lebih dulu, beserta proyek penyebabnya. | **Wajib** |
| **KIN-5** | Data mengikuti proyek yang boleh dilihat pengguna dan dapat disaring menurut unit atau sektor. Tidak ada penilaian per orang. | **Wajib** |
| **KIN-6** | Pengguna dapat mencoba target lain di layar untuk melihat unit mana yang tercapai. Percobaan ini tidak mengubah target resmi dan tidak tersimpan. | **Penting** |

## 6.17 Pengelola Akun — Akun dan Unit

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **AKN-1** | Pengelola akun dapat menambah akun serta mengubah nama, email, peran, dan unitnya. Izin mengelola akun terpisah dari peran. | **Wajib** |
| **AKN-2** | Sistem membuat kata sandi sementara yang tampil satu kali. Pemiliknya wajib membuat kata sandi sendiri saat pertama kali masuk. | **Wajib** |
| **AKN-3** | Setiap pengguna dapat mengganti kata sandinya. Perangkat lain yang memakai akun itu langsung keluar. | **Wajib** |
| **AKN-4** | Pengelola dapat menonaktifkan akun dan mengaktifkannya lagi. Akun nonaktif langsung keluar, tidak bisa dipilih, dan tidak menerima notifikasi, tetapi namanya tetap di riwayat. | **Wajib** |
| **AKN-5** | Sistem menolak menonaktifkan atau mengganti peran orang yang masih memegang proyek, tugas, atau risiko di proyek yang belum selesai, dan menyebutkan apa yang harus dialihkan. | **Wajib** |
| **AKN-6** | Pengelola tidak bisa mengubah peran atau izinnya sendiri. Selalu ada minimal satu Direksi dan satu pengelola yang aktif. | **Wajib** |
| **AKN-7** | Pengelola dapat menambah dan mengubah unit serta sektornya. Unit yang sudah dipakai tidak bisa dihapus. | **Wajib** |
| **AKN-8** | Sistem mencatat siapa mengubah akun dan unit, dan kapan. | **Wajib** |

# 7. Alur Pengguna Utama (Key User Flows)

Diagram use case, tabel hak akses, dan alur per peran ada di [use-case.html](use-case.html).

## 7.1 Menelusuri Proyek Terlambat

1. Direksi masuk dan melihat proyek berkondisi "Terlambat" di Ringkasan.
2. Direksi membuka proyek tersebut dan melihat timeline.
3. Direksi menemukan tugas berstatus "Terhambat" beserta alasan dan penanggung jawabnya.
4. Direksi menulis feedback pada proyek.

## 7.2 Perubahan Jadwal

1. Manajer Proyek membaca feedback dan mengajukan tenggat baru disertai alasan. Pengajuan berstatus "Menunggu".
2. Kepala Unit membuka Persetujuan dan membandingkan tenggat lama dengan tenggat baru.
3. Kepala Unit menyetujui. Bila tenggat barunya masih dalam batas 10% lama proyek setelah tenggat awal, pengajuan berstatus "Disetujui". Bila melewati batas, Direksi mengambil keputusan akhir.
4. Sistem memundurkan tenggat proyek dan tugas yang belum selesai.
5. Direksi melihat timeline yang sudah diperbarui.

## 7.3 Pengajuan Proyek Baru

1. Manajer Proyek mengisi data proyek, bisa mulai dari template, lalu mengirimkannya. Proyek berstatus "Diajukan".
2. Kepala Unit memeriksa dan menyetujuinya. Pengajuan diteruskan ke Direksi. Bila pengajunya Kepala Unit, langkah ini dilewati.
3. Direksi menyetujui. Proyek berstatus "Persiapan".
4. Bila memakai template, sistem membuat tugas, pembagian anggaran, dan risikonya.
5. Manajer Proyek menyusun tim, tugas, dan rincian anggaran, lalu mengajukan rencananya.
6. Kepala Unit menyetujui rencana itu. Proyek berstatus "Berjalan" dan setiap penanggung jawab diberi tahu tugasnya.

## 7.4 Memperbarui Tugas

1. Anggota membuka menu Tugas dan melihat tugasnya sendiri.
2. Anggota mengubah status tugas. Bila "Terhambat", ia mengisi alasannya.
3. Anggota membuka halaman tugas dan mengunggah bukti pengerjaan. Bukti tidak wajib untuk menandai tugas selesai.
4. Sistem memperbarui progres dan kondisi proyek, dan mencatatnya di riwayat tugas.
5. Sistem memberi tahu Manajer Proyek bahwa tugas selesai. Bila hasilnya belum cukup, Manajer Proyek mengembalikannya dengan alasan, dan tugas kembali berjalan.

## 7.5 Penolakan Pengajuan

1. Pihak yang berwenang membuka pengajuan dan memilih menolak.
2. Sistem meminta catatan penolakan.
3. Pengajuan berstatus "Ditolak". Pada perubahan jadwal, anggaran, atau status, data proyek tidak berubah. Pada proyek baru, proyek berstatus "Ditolak".
4. Pengaju membaca catatan di halaman proyek, memperbaiki datanya, lalu mengajukannya ulang.

## 7.6 Perubahan Anggaran

1. Manajer Proyek mengajukan anggaran baru disertai alasan. Pengajuan berstatus "Menunggu Kepala Unit".
2. Kepala Unit menyetujui. Bila anggaran baru masih dalam batas 10% dari anggaran awal, pengajuan berstatus "Disetujui" dan sistem mengganti anggaran proyek.
3. Bila melewati batas, pengajuan berstatus "Menunggu Direksi" dan anggaran proyek belum berubah sampai Direksi menyetujui.

## 7.7 Menunda, Membatalkan, dan Melanjutkan Proyek

1. Manajer Proyek memilih status baru dan menulis alasannya. Pengajuan berstatus "Menunggu Direksi".
2. Direksi menyetujui. Status proyek berganti, dan selama ditunda atau dibatalkan data proyek hanya bisa dibaca.
3. Untuk melanjutkan, Manajer Proyek mengajukan status "Berjalan". Tenggat baru bisa ikut diajukan, dan sistem mengusulkannya mundur selama proyek berhenti.

## 7.8 Menindaklanjuti Feedback

1. Manajer Proyek melihat jumlah feedback yang belum ditindaklanjuti di daftar proyek dan halaman proyek.
2. Manajer Proyek menandainya sudah ditindaklanjuti dengan jawaban singkat.
3. Penulis feedback mendapat notifikasi dan membaca jawaban itu di halaman proyek.

## 7.9 Menindaklanjuti Hasil Meeting

1. Manajer Proyek menjadwalkan meeting. Peserta mendapat undangan di Notifikasi.
2. Setelah meeting dimulai, Manajer Proyek menulis notulen dan keputusan. Peserta mendapat pemberitahuan.
3. Manajer Proyek menjadikan keputusan sebagai tugas, lalu memilih penanggung jawab dan tenggatnya.
4. Penanggung jawab mengerjakan tugas itu, dan statusnya terlihat di halaman meeting.

## 7.10 Mencetak Laporan

1. Direksi memilih unit di Ringkasan, atau membiarkannya "Semua unit", lalu memilih "Cetak rekap".
2. Untuk satu proyek, pengguna memilih "Cetak laporan" di halaman proyek.
3. Pengguna mencetak laporan atau menyimpannya sebagai PDF.

## 7.11 Mencatat Pengeluaran

1. Manajer Proyek membagi anggaran proyek ke kategori biaya.
2. Manajer Proyek mencatat setiap pengeluaran. Realisasi proyek langsung bertambah.
3. Direksi dan Kepala Unit melihat kategori yang melebihi rencana, dan membandingkan biaya dengan progres di kurva-S.
4. Bila anggaran proyek tidak cukup, Manajer Proyek mengajukan perubahan anggaran.

## 7.12 Melihat Dampak Tugas yang Terlambat

1. Manajer Proyek menentukan tugas mana yang harus menunggu tugas lain.
2. Satu tugas terlambat. Sistem menampilkan perkiraan mundurnya tugas-tugas berikutnya dan perkiraan selesai proyek.
3. Manajer Proyek mengatur ulang tugas, atau mengajukan perubahan jadwal.
4. Setelah tugas itu selesai, penanggung jawab tugas berikutnya mendapat notifikasi bahwa tugasnya bisa dimulai.

## 7.13 Memindahkan Data dari Excel

1. Manajer Proyek mengunduh contoh berkas, lalu mengisi tugas atau pengeluarannya.
2. Manajer Proyek mengunggah berkas itu. Bila ada baris yang salah, sistem menyebutkan barisnya dan tidak menyimpan apa pun.
3. Setelah semua baris benar, sistem menyimpannya dan memberi tahu penanggung jawab tugas.

## 7.14 Serah Terima Proyek

1. Manajer Proyek memeriksa hasil setiap tugas, lalu memilih "Terima" atau "Kembalikan".
2. Setelah semua tugas selesai, Manajer Proyek memilih "Ajukan serah terima". Sistem menunjukkan syarat yang belum terpenuhi.
3. Kepala Unit melihat biaya akhir, tenggat awal, dan tugas tanpa bukti, lalu memutuskan.
4. Bila disetujui, proyek berstatus "Selesai" dan Direksi diberi tahu.

# 8. Model Data (High-Level)

| **Entitas** | **Field Utama** | **Keterangan** |
| --- | --- | --- |
| **unit** | id, name, sector | Unit bisnis pemilik proyek |
| **user** | id, name, email, role, unit_id, manages_accounts, must_change_password, disabled_at | Akun pengguna dengan satu peran. disabled_at terisi berarti nonaktif |
| **account_log** | id, user_id, text, detail | Riwayat perubahan akun dan unit |
| **project** | id, name, description, unit_id, manager_id, status, start_date, end_date, initial_end_date, budget, initial_budget, spent, template_id | Status: diajukan, persiapan, berjalan, ditunda, selesai, ditolak, ditarik, dibatalkan |
| **project_template** | id, unit_id, created_by, name, description, content | Susunan tugas, persentase anggaran, dan risiko. unit_id kosong untuk template bawaan |
| **project_member** | project_id, user_id, duty | Keanggotaan tim proyek |
| **task** | id, project_id, phase, title, description, assignee_id, start_date, due_date, planned_due_date, weight, status, blocked_reason, blocked_at, returned_reason, checked_at, event_id, decision | Satu penanggung jawab per tugas. planned_due_date tenggat rencana, weight lama rencananya dalam hari, checked_at saat hasilnya diterima manajer. event_id dan decision terisi bila tugas berasal dari keputusan meeting |
| **task_dependency** | task_id, depends_on_id | Tugas yang harus selesai lebih dulu |
| **budget_item** | id, project_id, category, amount | Rencana biaya per kategori |
| **expense** | id, project_id, user_id, category, amount, spent_on, note | Pengeluaran. Jumlahnya menjadi spent pada project |
| **risk** | id, project_id, owner_id, title, likelihood, impact, mitigation, status | Status: terbuka, terjadi, ditutup |
| **task_file** | id, task_id, user_id, name, path, mime, size, note | Bukti pengerjaan, berkasnya disimpan di server ProjectX |
| **task_log** | id, task_id, user_id, type, status, body, created_at | Riwayat dan catatan tugas |
| **project_log** | id, project_id, user_id, kind, text, detail, created_at | Riwayat proyek |
| **notice** | id, user_id, project_id, kind, title, body, url, read_at, created_at | Notifikasi untuk satu pengguna |
| **document_task** | document_id, task_id | Dokumen proyek yang terkait dengan tugas |
| **event** | id, project_id, type, title, starts_at, ends_at, location, created_by, minutes, decisions, minutes_by, minutes_at | Meeting atau event, project_id kosong untuk acara umum. Notulen hanya untuk meeting proyek |
| **event_attendee** | event_id, user_id | Peserta acara |
| **approval** | id, type, project_id, requested_by, reason, old_value, new_value, new_end_date, status, decided_by, note, decided_at, endorsed_by, endorsed_at | Jenis: proyek baru, jadwal, anggaran, status. Status: menunggu, disetujui, ditolak, ditarik |
| **document** | id, project_id, name, kind, url, path, mime, size, added_by | Berkas yang diunggah, atau url ke penyimpanan lain |
| **feedback** | id, project_id, author_id, body, created_at, reply, handled_by, handled_at | Komentar pada proyek beserta tindak lanjutnya |

# 9. Kebutuhan Non-Fungsional (Non-Functional Requirements)

- **Keamanan & hak akses :** setiap pembacaan dan perubahan data diperiksa di server. Kata sandi disimpan dalam bentuk hash. Percobaan masuk yang gagal dibatasi per akun dan per alamat jaringan. Mode demo wajib dimatikan bila aplikasi dibuka ke internet.
- **Ketahanan koneksi :** aplikasi dapat didemokan tanpa internet.
- **Kesegaran data :** perubahan dari satu perangkat muncul di perangkat lain dalam waktu sekitar 15 detik. Layar hanya memuat ulang isinya bila ada yang berubah.
- **Integritas data :** keputusan persetujuan dan akibatnya disimpan sekaligus, dan tidak dapat diputuskan dua kali.
- **Responsivitas :** nyaman di laptop dan proyektor. Tugas dan kalender juga nyaman di ponsel.
- **Aksesibilitas :** kondisi disampaikan dengan teks selain warna, dapat dipakai dengan keyboard, dan kontras memenuhi WCAG AA.
- **Bahasa & waktu :** antarmuka berbahasa Indonesia dan waktu ditampilkan dalam WITA.

# 10. Integrasi Pihak Ketiga

Tidak ada integrasi pada MVP. Sistem berdiri sendiri, dan tautan dokumen hanya mengarah ke berkas di penyimpanan yang sudah ada.

# 11. Fitur Usulan / Fase Lanjutan

Fitur berikut diusulkan pengembang dan belum dibahas rinci dengan klien.

- **Notifikasi lewat email atau WhatsApp.** Pemberitahuan tetap sampai saat pengguna tidak membuka ProjectX.
- **Impor daftar karyawan.** Banyak akun ditambahkan sekaligus dari Excel.
- **SSO.** Karyawan dapat masuk dengan akun perusahaan.
- **Kurva-S dengan bobot biaya.** Rencana dihitung dari nilai pekerjaan, bukan lama tugas, sesuai kebiasaan proyek konstruksi.
- **Integrasi kalender luar.** Meeting tersambung dengan kalender yang dipakai karyawan.
- **Aplikasi ponsel.** Akses lebih mudah bagi tim lapangan.

# 12. Pertanyaan Terbuka / TBD

- Siapa nama pengembang yang dicantumkan sebagai penyusun dokumen ini?
- Apakah Mamuju Energy dan Kerinci Merangin Hidro dipakai sebagai unit terpisah, dan apakah Bumi Logistik Utama sama dengan Kalla Logistics di bagan grup? Enam nama unit awal sudah dikonfirmasi pada 24 Desember 2026.
- Departemen mana lagi selain ICT yang memiliki proyek sendiri?
- Apakah Kepala Unit perlu melihat proyek ICT yang dikerjakan untuk unitnya? Saat ini hanya anggota timnya yang bisa.
- Apakah ProjectX nama final, dan apakah tanda K di KALLA Design System sudah boleh dipakai sebagai logo?
- Kapan tanggal presentasi kepada direksi? Sejauh ini hanya disebutkan "secepatnya".
- Apakah pembagian kewenangan persetujuan sudah sesuai aturan Kalla? Berapa batas kenaikan anggaran yang boleh diputuskan Kepala Unit? Angka 10% dari anggaran awal adalah usulan pengembang.
- Berapa lama kemunduran jadwal yang boleh diputuskan Kepala Unit sendiri? Saat ini 10% dari lama proyek.
- Siapa yang menerima hasil proyek saat serah terima? Saat ini Kepala Unit dari unit pemilik proyek.
- Apakah batas waktu kabar sudah tepat? Pengajuan diingatkan setiap 3 hari, tugas terhambat naik ke Kepala Unit setelah 3 hari dan ke Direksi setelah 7 hari, dan tugas berjalan dimintakan kabar setiap 7 hari.
- Bagaimana format rincian biaya yang dipakai Kalla saat ini, dan apakah tujuh kategori di Bab 6.13 sudah cukup? Apakah pengeluaran perlu disetujui sebelum dicatat?
- Apakah semua peran boleh melihat rincian pengeluaran proyek? Saat ini semua yang bisa melihat proyek bisa melihatnya.
- Apakah Pemantau boleh melihat semua proyek, atau hanya proyek tertentu?
- Berapa target KPI yang berlaku di Kalla? Angka di halaman Kinerja (90%, 95%, 95%, dan 3 hari) adalah usulan pengembang.
- Apakah batas 5 tugas aktif tepat sebagai tanda kelebihan beban?
- Di mana proyek dicatat saat ini, dan apakah data lamanya perlu dipindahkan?
- Di mana dokumen proyek disimpan saat ini?
- Seperti apa berkas Excel proyek yang dipakai Kalla, supaya kolom impornya bisa disesuaikan?
- Apakah empat template bawaan sudah sesuai dengan cara kerja Kalla? Isinya masih susunan umum dari pengembang.
- Bila dilanjutkan, di mana aplikasi di-hosting, berapa anggarannya, dan adakah kebijakan keamanan data yang harus dipenuhi?
- Berapa perkiraan jumlah pengguna dan proyek bila dipakai seluruh grup?

# 13. Glosarium

- **Unit :** unit bisnis di dalam Kalla Group atau departemen korporat seperti ICT. Setiap proyek dimiliki satu unit.
- **Sektor :** kelompok unit sesuai bagan grup, misalnya Otomotif, Konstruksi, atau Energi.
- **Proyek :** pekerjaan dengan jadwal, anggaran, satu manajer, dan tim.
- **Tugas :** pekerjaan dalam satu proyek dengan satu penanggung jawab dan tenggat.
- **Tahap :** pengelompokan tugas di dalam timeline.
- **Timeline :** tampilan jadwal proyek dan tugas pada garis waktu.
- **Acara :** meeting atau event di kalender.
- **Template :** susunan tugas, pembagian anggaran, dan risiko yang bisa dipakai lagi untuk proyek baru.
- **Notulen :** catatan pembahasan dan keputusan sebuah meeting.
- **Riwayat :** catatan siapa mengubah apa pada proyek dan kapan.
- **Pengajuan :** permintaan persetujuan untuk proyek baru atau perubahan jadwal, anggaran, atau status proyek.
- **Anggaran awal :** anggaran proyek saat disetujui pertama kali, menjadi dasar batas kenaikan anggaran.
- **Ditunda :** proyek dihentikan sementara dan bisa dilanjutkan lagi.
- **Ditarik :** pengajuan yang dibatalkan sendiri oleh pengajunya sebelum diputuskan.
- **Realisasi :** biaya proyek yang sudah terpakai, yaitu jumlah semua pengeluaran yang dicatat.
- **Kurva-S :** grafik yang membandingkan rencana, tugas selesai, dan biaya terpakai sepanjang proyek.
- **Menunggu :** keadaan tugas yang baru bisa dimulai setelah tugas lain selesai. Berbeda dengan Terhambat, yang disebabkan kendala.
- **Risiko :** hal yang mungkin mengganggu proyek, beserta cara menanganinya. Berbeda dengan kondisi Berisiko, yaitu proyek yang memiliki tugas terhambat.
- **Terhambat :** status tugas yang tidak bisa dilanjutkan karena suatu kendala.
- **MVP :** versi awal dengan fitur minimum yang sudah dapat dipakai.
- **SSO :** masuk ke banyak aplikasi dengan satu akun perusahaan.
- **WITA :** Waktu Indonesia Tengah.

---

*Dokumen ini merupakan draft sementara dan dapat berubah seiring pembahasan lebih lanjut dengan klien.*
