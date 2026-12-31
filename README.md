# ProjectX

Manajemen proyek Departemen ICT Kalla: timeline semua proyek, tugas per orang, kalender, persetujuan, tim, dokumen, feedback, notulen meeting, rincian anggaran, kurva-S, risiko, notifikasi, dan laporan siap cetak. Semua proyek dikerjakan Departemen ICT. Unit bisnis masuk sebagai Pengguna untuk melihat proyek yang dibuat untuk unitnya dan memberi feedback. Versi ini untuk demo. Unit penggunanya 21: 20 unit bisnis sesuai bagan grup di kalla.co.id dan Departemen ICT sendiri. Nama unitnya asli, sedangkan proyek, orang, dan angkanya fiktif.

Laravel 13, React 19 (Inertia), MySQL 8, dan KALLA Design System dari FigCraft.

## Menjalankan

Butuh PHP 8.3, Composer, Node.js, dan MySQL yang sedang berjalan.

```powershell
composer install
npm install
copy .env.example .env
php artisan key:generate
mysql -u root -e "CREATE DATABASE projectx; CREATE DATABASE projectx_test"
php artisan migrate --seed
npm run build
.\jalankan.cmd
```

Buka http://localhost:8010 dan pilih salah satu peran, atau pilih orang lain di "Akun lain" untuk melihat dari sisi unit pengguna mana pun.

Untuk masuk dengan email dan kata sandi, isi `DEMO_PASSWORD` di `.env` lalu jalankan `php artisan db:seed`. Bila kosong, kata sandi akun contoh dibuat acak dan hanya tombol masuk cepat yang bisa dipakai.

## Alur demo

1. **Kepala ICT**: di Ringkasan, Sistem Gudang Terpadu yang terlambat 12 hari sudah terbuka di Perlu perhatian. Baca alasan tugas yang terhambat. Di halaman proyeknya terlihat dampaknya: tugas berikutnya ikut mundur dan proyek diperkirakan lewat tenggat, sementara di Kurva-S biaya sudah mendahului progres.
2. **Pengguna**: wakil Bumi Logistik Utama hanya melihat proyek untuk unitnya dan untuk semua unit. Buka proyek yang sama, lalu tulis feedback.
3. **Manajer Proyek**: jawab feedback itu, pilih Ajukan perubahan, dan isi tenggat baru.
4. **Kepala ICT**: buka Persetujuan, lalu setujui. Timeline langsung bergeser dan proyek tidak lagi terlambat. Di Riwayat terlihat siapa yang mengajukan dan memutuskan.
5. **Manajer Proyek**: buka meeting terakhir proyek itu, lalu pilih Jadikan tugas pada salah satu keputusannya. Penanggung jawabnya mendapat notifikasi. Coba juga Catat pengeluaran, realisasinya langsung bertambah.
6. **Kepala ICT**: pilih Cetak rekap di Ringkasan, atau Cetak laporan di halaman proyek, lalu simpan sebagai PDF. Pilih Ekspor Excel bila angkanya ingin diolah lagi.
7. **Manajer Proyek**: buka Proyek, pilih Template, lalu Pakai template dan pilih unit penggunanya. Setelah Kepala ICT menyetujui, tugas, pembagian anggaran, dan risikonya sudah terisi dan proyek masuk masa persiapan. Atur orangnya, lalu pilih Ajukan rencana. Proyek berjalan setelah Kepala ICT menyetujuinya.
8. **Anggota**: buka Tugas, lalu pilih Selesaikan pada salah satu tugas. **Manajer Proyek**: buka notifikasinya, pilih Kembalikan, dan tulis yang masih kurang. Alasannya tampil di tugas anggota itu. Bila hasilnya sudah baik, pilih Terima. Setelah semua tugas selesai dan diterima, proyeknya bisa diajukan serah terima ke Kepala ICT.

Untuk menunjukkan satu unit atau sektor saja, klik sektornya di Ringkasan, atau pakai saringan unit di Ringkasan, Proyek, Tugas, dan Persetujuan.

Ganti peran lewat "Lihat sebagai" di sidebar. Kepala ICT bisa menekan "Kembalikan data contoh" untuk mengulang dari awal. Tanggal contoh dihitung dari hari data diisi, jadi tekan tombol itu pada hari demo.

## Pemeriksaan

```powershell
php artisan test --parallel --processes=4
npx tsc --noEmit
```

## Sebelum dipakai dengan data asli

- Isi `APP_ENV=production` dan `APP_DEBUG=false`. Mode demo mati sendiri di production. Selama mode demo menyala, siapa pun yang bisa membuka alamatnya bisa masuk sebagai Kepala ICT.
- Jangan jalankan `db:seed`, karena isinya data contoh. Buat akun pertama dengan perintah ini, lalu masuk dengan kata sandi sementara yang ditampilkan. Unit dan akun lain ditambahkan dari menu Akun.

  ```powershell
  php artisan akun:pengelola nama@perusahaan.com --nama="Nama Lengkap"
  ```

  Perintah yang sama dengan `--sandi` memulihkan pengelola yang lupa kata sandinya. Untuk yang lain, pakai tombol Kata sandi sementara di menu Akun.
- Akun pertama itu berperan Kepala ICT. Tambahkan staf ICT sebagai Manajer Proyek dan Anggota, lalu minimal satu Pengguna untuk setiap unit yang perlu memantau proyeknya.
- Di `config/projectx.php` ada `blocked_days` (tugas terhambat dikabarkan ke Kepala ICT), `budget_warning_percent` (peringatan anggaran), dan `news_days` (tugas berjalan tanpa kabar).
- **Jalankan penjadwal.** Tanpa ini email notifikasi tidak pernah terkirim, dan pengingat hanya dibuat saat orangnya membuka aplikasi. Di Linux, tambahkan baris ini ke crontab (`crontab -e`) dengan folder proyek yang benar:

  ```
  * * * * * cd /path/ke/projectx && php artisan schedule:run >> /dev/null 2>&1
  ```

  Di Windows, buat tugas di Task Scheduler yang menjalankan `php artisan schedule:run` di folder proyek, diulang tiap 1 menit. Penjadwal menjalankan `pengingat:jalankan` tiap jam (07.00 sampai 18.00) dan `notifikasi:email` tiap 5 menit.
- Untuk email, isi `MAIL_MAILER=smtp`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, dan `MAIL_FROM_ADDRESS` di `.env`. Bawaannya `log`, yang hanya menulis email ke berkas log. Isi juga `APP_URL` dengan alamat aplikasi, karena tautan di email memakainya.
- Belum ada: SSO.
- Bukti tugas dan dokumen proyek disimpan di `storage/app/private` (`bukti` dan `dokumen`). Sertakan folder ini dalam cadangan bersama database, dan atur `upload_max_filesize` minimal 25M serta `post_max_size` minimal 55M di `php.ini`.

Dokumen lain: [PRD](docs/PRD.md).
