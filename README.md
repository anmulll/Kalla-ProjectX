# ProjectX

Manajemen proyek Kalla Group: timeline semua proyek, tugas per orang, kalender, persetujuan, tim, dokumen, feedback, notulen meeting, rincian anggaran, kurva-S, risiko, notifikasi, dan laporan siap cetak. Versi ini untuk demo ke Direksi. Isinya 21 unit: 20 unit bisnis sesuai bagan grup di kalla.co.id dan Departemen ICT. Nama unitnya asli, sedangkan proyek, orang, dan angkanya fiktif.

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

Buka http://localhost:8010 dan pilih salah satu peran, atau pilih "Dari unit lain" untuk melihat dari sisi unit mana pun.

Untuk masuk dengan email dan kata sandi, isi `DEMO_PASSWORD` di `.env` lalu jalankan `php artisan db:seed`. Bila kosong, kata sandi akun contoh dibuat acak dan hanya tombol masuk cepat yang bisa dipakai.

## Alur demo

1. **Direksi**: di Ringkasan, Gudang Distribusi Kariango yang terlambat 12 hari sudah terbuka di Perlu perhatian. Baca alasan tugas yang terhambat, lalu tulis feedback langsung di sana. Di halaman proyeknya terlihat dampaknya: tugas berikutnya ikut mundur dan proyek diperkirakan lewat tenggat, sementara di Kurva-S biaya sudah mendahului progres.
2. **Manajer Proyek**: buka proyek yang sama, pilih Ajukan perubahan, dan isi tenggat baru.
3. **Kepala Unit**: buka Persetujuan, lalu setujui. Bila mundurnya lebih dari 10% lama proyek (pada proyek ini lebih dari 15 hari), keputusan akhirnya di **Direksi**.
4. **Direksi**: timeline sudah bergeser dan proyek tidak lagi terlambat. Di Riwayat terlihat siapa yang mengajukan dan memutuskan.
5. **Manajer Proyek**: buka meeting terakhir proyek itu, lalu pilih Jadikan tugas pada salah satu keputusannya. Penanggung jawabnya mendapat notifikasi. Coba juga Catat pengeluaran, realisasinya langsung bertambah.
6. **Direksi**: pilih Cetak rekap di Ringkasan, atau Cetak laporan di halaman proyek, lalu simpan sebagai PDF. Pilih Ekspor Excel bila angkanya ingin diolah lagi.
7. **Manajer Proyek**: buka Proyek, pilih Template, lalu Ajukan proyek. Setelah Kepala Unit dan Direksi menyetujui, tugas, pembagian anggaran, dan risikonya sudah terisi dan proyek masuk masa persiapan. Atur orangnya, lalu pilih Ajukan rencana. Proyek berjalan setelah Kepala Unit menyetujuinya.
8. **Anggota**: buka Tugas, lalu pilih Selesaikan pada salah satu tugas. **Manajer Proyek**: buka notifikasinya, pilih Kembalikan, dan tulis yang masih kurang. Alasannya tampil di tugas anggota itu. Bila hasilnya sudah baik, pilih Terima. Setelah semua tugas selesai dan diterima, proyeknya bisa diajukan serah terima ke Kepala Unit.

Untuk menunjukkan satu unit atau sektor saja, klik sektornya di Ringkasan, atau pakai saringan unit di Ringkasan, Proyek, Tugas, dan Persetujuan.

Ganti peran lewat "Lihat sebagai" di sidebar. Direksi bisa menekan "Kembalikan data contoh" untuk mengulang dari awal. Tanggal contoh dihitung dari hari data diisi, jadi tekan tombol itu pada hari demo.

## Pemeriksaan

```powershell
php artisan test --parallel --processes=4
npx tsc --noEmit
```

## Sebelum dipakai dengan data asli

- Isi `APP_ENV=production` dan `APP_DEBUG=false`. Mode demo mati sendiri di production. Selama mode demo menyala, siapa pun yang bisa membuka alamatnya bisa masuk sebagai Direksi.
- Jangan jalankan `db:seed`, karena isinya data contoh. Buat akun pertama dengan perintah ini, lalu masuk dengan kata sandi sementara yang ditampilkan. Unit dan akun lain ditambahkan dari menu Akun.

  ```powershell
  php artisan akun:pengelola nama@perusahaan.com --nama="Nama Lengkap"
  ```

  Perintah yang sama dengan `--sandi` memulihkan pengelola yang lupa kata sandinya. Untuk yang lain, pakai tombol Kata sandi sementara di menu Akun.
- Tambahkan minimal satu akun Direksi dan satu Kepala Unit per unit. Tanpa Kepala Unit, pengajuan unit itu langsung ke Direksi.
- Batas kenaikan anggaran yang cukup diputuskan Kepala Unit ada di `config/projectx.php` (`budget_limit_percent`, sekarang 10% dari anggaran awal). Batas kemunduran jadwal ada di `schedule_limit_percent` (10% dari lama proyek, dihitung dari tenggat awal). Sesuaikan dengan aturan Kalla.
- Di berkas yang sama ada `blocked_days` (tugas terhambat naik ke Kepala Unit dan Direksi), `budget_warning_percent` (peringatan anggaran), dan `news_days` (tugas berjalan tanpa kabar). Pengingat dibuat saat orangnya membuka aplikasi.
- Belum ada: SSO, notifikasi lewat email (saat ini hanya di dalam aplikasi).
- Bukti tugas dan dokumen proyek disimpan di `storage/app/private` (`bukti` dan `dokumen`). Sertakan folder ini dalam cadangan bersama database, dan atur `upload_max_filesize` minimal 25M serta `post_max_size` minimal 55M di `php.ini`.

Dokumen lain: [PRD](docs/PRD.md), [spesifikasi](docs/superpowers/specs/2026-12-24-projectx-design.md), [desain](DESIGN.md).
