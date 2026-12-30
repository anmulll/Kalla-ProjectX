<?php

namespace App\Providers;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Perekam DevTools Inertia aktif sendiri di lingkungan local dan memperlambat halaman besar. Nyalakan lewat INERTIA_DEVTOOLS_ENABLED=true.
        config(['inertia.devtools.enabled' => config('inertia.devtools.enabled') ?? false]);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Gate::define('kelola-akun', fn (User $user) => $user->manages_accounts);
        // Nama ruang kerja, warna proyek, dan jam kerja anggota.
        Gate::define('atur-ruang-kerja', fn (User $user) => $user->role === Role::KepalaIct || $user->manages_accounts);
    }
}
