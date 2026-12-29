<?php

use App\Enums\Role;
use App\Mail\NoticeDigest;
use App\Models\AccountLog;
use App\Models\User;
use App\Support\Reminders;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Str;

Artisan::command('akun:pengelola {email} {--nama= : Wajib untuk akun baru} {--peran=kepala_ict : kepala_ict, manajer, atau anggota, untuk akun baru} {--sandi : Buat kata sandi sementara baru}', function () {
    $email = Str::lower($this->argument('email'));
    $user = User::firstOrNew(['email' => $email]);
    $new = ! $user->exists;
    if ($new) {
        $role = Role::tryFrom($this->option('peran'));
        if (! filter_var($email, FILTER_VALIDATE_EMAIL) || ! $this->option('nama') || ! $role || $role->needsUnit()) {
            $this->error('Akun baru perlu email yang valid, --nama, dan --peran=kepala_ict, manajer, atau anggota.');

            return 1;
        }
        $user->forceFill(['name' => $this->option('nama'), 'role' => $role]);
    }
    $password = $new || $this->option('sandi') ? $user->issuePassword() : null;
    $user->forceFill(['manages_accounts' => true, 'disabled_at' => null])->save();
    AccountLog::record(null, ($new ? 'menambahkan' : 'menjadikan')." $user->name ".($new ? 'sebagai admin akun' : 'admin akun'), $password && ! $new ? 'Password sementara dibuat' : null);

    $this->info("$user->name ($email) sekarang mengelola akun.");
    if ($password) {
        $this->line("Password sementara: $password");
    }
})->purpose('Membuat atau memulihkan akun yang boleh mengelola akun lain');

Artisan::command('pengingat:jalankan', function () {
    // Kegagalan untuk satu orang dicatat, yang lain tetap diperiksa.
    User::active()->get()->each(fn (User $user) => rescue(fn () => Reminders::run($user)));
})->purpose('Membuat pengingat deadline, blocker, approval, dan workload untuk semua akun');

Artisan::command('notifikasi:email', function () {
    $this->info(NoticeDigest::sendPending().' email terkirim.');
})->purpose('Mengirim notifikasi yang belum dibaca ke email');

// Setiap jam, bukan sekali sehari: pengingat yang sama tidak dibuat dua kali, dan server yang sempat mati menyusul sendiri.
Schedule::command('pengingat:jalankan')->hourly()->between('7:00', '18:00')->withoutOverlapping(30);
Schedule::command('notifikasi:email')->everyFiveMinutes()->withoutOverlapping(30);
