# Arsitektur Sistem

## Kalla ProjectX

| | |
| --- | --- |
| Versi dokumen | 1.0 |
| Tanggal | 31 Desember 2026 |
| Disusun oleh | [nama penyusun] |
| Dokumen terkait | [PRD](PRD.md), [SRS](SRS.md) |

## 1. Gambaran besar

ProjectX adalah **monolit**: satu aplikasi Laravel yang melayani halaman React lewat Inertia, dengan satu database MySQL. Tidak ada API terpisah. Pilihan ini cocok untuk satu departemen: satu kode, satu tempat pemasangan, dan hak akses diperiksa di satu lapisan.

![Diagram konteks](diagram/konteks.png)

## 2. Tumpukan teknologi

| Lapisan | Teknologi | Kegunaan |
| --- | --- | --- |
| Antarmuka | React 19, TypeScript, Tailwind CSS 4, Vite 8 | Halaman dan komponen |
| Penghubung | Inertia 3 | Halaman React tanpa perlu membuat API |
| Server | PHP 8.3, Laravel 13 | Route, validasi, hak akses, aturan bisnis |
| Data | MySQL 8 | Data aplikasi, sesi, dan cache |
| Berkas | Penyimpanan lokal privat | Bukti tugas dan dokumen |
| Excel | OpenSpout 4 | Impor dan ekspor |
| Desain | KALLA Design System, Inter, Lucide | Tampilan |
| Mutu | PHPUnit 12, Laravel Pint | Test dan gaya kode |

## 3. Komponen

![Diagram komponen](diagram/komponen.png)

| Folder | Isi |
| --- | --- |
| `routes/` | Daftar alamat (101 route) dan jadwal perintah |
| `app/Http/` | Controller dan middleware |
| `app/Policies/` | Aturan hak akses |
| `app/Models/`, `app/Enums/` | Data dan aturan bisnis |
| `app/Support/` | Perhitungan dan layanan |
| `resources/js/pages/` | Halaman React |
| `database/migrations/` | Struktur database |
| `tests/Feature/` | Test otomatis |

### 3.1 Layanan di app/Support

| Layanan | Tugas |
| --- | --- |
| Forecast | Memperkirakan mundurnya jadwal akibat ketergantungan |
| Curve | Menyusun titik kurva-S |
| Workload | Membagi jam tugas ke hari kerja |
| Assign | Mengusulkan penanggung jawab |
| Prd | Membaca berkas PRD dan membuat templatnya |
| Excel | Membaca dan menulis berkas Excel |
| Github | Mengambil aktivitas repo, disimpan sementara 10 menit |
| Reminders | Membuat pengingat |
| Present | Menentukan data apa saja yang dikirim ke peramban |

## 4. Alur satu permintaan

1. Peramban meminta halaman atau mengirim formulir.
2. Middleware memeriksa sesi, token CSRF, dan status akun.
3. Controller memeriksa hak lewat Policy dan memvalidasi masukan.
4. Model menjalankan aturan bisnis; perubahan penting memakai transaksi.
5. Present menyusun data, lalu Inertia mengirimnya ke React.

**Penyegaran antar perangkat.** Peramban bertanya ke `/denyut` tiap 15 detik. Jawabannya hanya sebuah tanda. Halaman diambil ulang bila tandanya berubah. Cara ini sederhana dan tidak memerlukan server WebSocket.

## 5. Model data

![Diagram relasi antar tabel](diagram/erd.png)

Proyek adalah pusat data. Kolom penting:

- `tasks.planned_due_date` dikunci sebagai ukuran keterlambatan, terpisah dari `due_date` yang boleh digeser.
- `projects.initial_end_date` menyimpan tenggat awal.
- `projects.spent` selalu sama dengan jumlah `expenses`.

Kamus data ada di [SRS](SRS.md) Bab 7.

## 6. Siklus proyek dan persetujuan

![Siklus status proyek](diagram/status-proyek.png)

![Alur persetujuan](diagram/alur-persetujuan.png)

## 7. Proses latar belakang

| Perintah | Jadwal | Fungsi |
| --- | --- | --- |
| `pengingat:jalankan` | Tiap jam, pukul 07.00 sampai 18.00 | Membuat pengingat |
| `notifikasi:email` | Tiap 5 menit | Mengirim ringkasan notifikasi |

Keduanya berjalan hanya bila server menjalankan `php artisan schedule:run` tiap menit. Pengingat juga dibuat saat seseorang membuka aplikasi. Email hanya terkirim lewat penjadwal. Antrean (queue) belum dipakai.

## 8. Keamanan

| Ancaman | Penanganan |
| --- | --- |
| Akses data tanpa hak | Policy pada route yang mengubah data; daftar disaring menurut peran |
| Tebak kata sandi | Pembatasan percobaan per email, akun, dan alamat |
| Pemalsuan permintaan (CSRF) | Token CSRF bawaan Laravel |
| Berkas berbahaya | Jenis dan isi diperiksa, disimpan privat, dikirim dengan `nosniff` |
| Rumus berbahaya di Excel | Semua sel teks ditulis sebagai teks |
| Berkas Word jebakan | DTD dan isi yang terlalu besar ditolak |
| Token GitHub disalahgunakan | Token hanya dipakai untuk repo dalam daftar yang diizinkan |
| Halaman tersimpan setelah keluar | Header `no-store` dan penghapusan riwayat Inertia |
| Masuk tanpa kata sandi | Mode demo selalu mati bila `APP_ENV=production` |

Kata sandi disimpan sebagai hash bcrypt. Rahasia (kunci aplikasi, kata sandi database dan email, token) hanya ada di berkas `.env` yang tidak masuk repositori.

## 9. Pemasangan

![Diagram pemasangan](diagram/deployment.png)

### 9.1 Langkah untuk pemakaian nyata

1. Siapkan server dengan PHP 8.3, MySQL 8, dan web server dengan HTTPS.
2. Atur `.env`: `APP_ENV=production`, `APP_DEBUG=false`, `DEMO_MODE=false`, database, dan SMTP.
3. Jalankan `composer install --no-dev`, `npm ci`, `npm run build`, dan `php artisan migrate --force`.
4. Buat akun pertama dengan `php artisan akun:pengelola`. Jangan jalankan `db:seed`.
5. Jadwalkan `php artisan schedule:run` tiap menit.
6. Naikkan batas unggah PHP: `upload_max_filesize` 25M dan `post_max_size` 55M.
7. Cadangkan database dan folder `storage/app/private` setiap hari, lalu coba pulihkan.

## 10. Keputusan arsitektur

| Keputusan | Alasan | Konsekuensi |
| --- | --- | --- |
| Monolit Laravel + Inertia | Paling sedikit bagian yang harus dirawat | Aplikasi ponsel nanti memerlukan API |
| Tanya berkala, bukan WebSocket | Tidak perlu layanan tambahan | Jeda sampai 15 detik |
| Membaca PRD dengan aturan, tanpa AI | Hasilnya bisa diduga, tanpa biaya, data tidak keluar | Format PRD harus mendekati templat |
| Sesi dan cache di database | Tidak perlu Redis | Beban database naik bila pengguna banyak |
| Berkas di disk server | Sederhana, hak akses tetap dijaga aplikasi | Cadangan harus mencakup folder berkas |
| Hanya MySQL | Satu target yang diuji | Ganti database perlu mengubah kueri pergeseran jadwal |

## 11. Batas skala dan hal yang perlu dibenahi

- Sasaran saat ini puluhan pengguna pada satu server. Belum pernah diuji beban.
- Setiap perubahan membuat semua layar yang terbuka memuat ulang datanya. Untuk ratusan pengguna, tanda perubahan perlu dipisah per proyek.
- Notifikasi belum pernah dibersihkan, jadi tabelnya terus bertambah.
- Daftar hari libur (`config/holidays.php`) baru berisi 2026 dan 2027.
- Belum ada CI (pemeriksaan otomatis saat kode dikirim ke GitHub).
