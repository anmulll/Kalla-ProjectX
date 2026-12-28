<?php

use App\Enums\Role;
use App\Models\AccountLog;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;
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
    AccountLog::record(null, ($new ? 'menambahkan' : 'menjadikan')." $user->name ".($new ? 'sebagai pengelola akun' : 'pengelola akun'), $password && ! $new ? 'Kata sandi sementara dibuat' : null);

    $this->info("$user->name ($email) sekarang mengelola akun.");
    if ($password) {
        $this->line("Kata sandi sementara: $password");
    }
})->purpose('Membuat atau memulihkan akun yang boleh mengelola akun lain');
