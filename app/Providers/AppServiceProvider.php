<?php

namespace App\Providers;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Middleware\TrustProxies;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\ValidationException;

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
        // Kosong: tidak ada yang dipercaya, jadi header X-Forwarded-* dari siapa pun diabaikan.
        if ($proxies = config('projectx.trusted_proxies')) {
            TrustProxies::at($proxies);
        }
        // Unggahan, catatan, dan feedback: satu akun tidak boleh membanjiri penyimpanan atau notifikasi. Pesannya tampil di formulir mana pun.
        RateLimiter::for('kirim', fn (Request $request) => Limit::perMinute(20)->by($request->user()->id)->response(fn () => throw ValidationException::withMessages(
            array_fill_keys(['body', 'files', 'file', 'url', 'document_id'], 'Terlalu banyak kiriman dalam satu menit. Tunggu sebentar, lalu coba lagi.'))));
        Gate::define('kelola-akun', fn (User $user) => $user->manages_accounts);
        // Nama ruang kerja, warna proyek, dan jam kerja anggota.
        Gate::define('atur-ruang-kerja', fn (User $user) => $user->role === Role::KepalaIct || $user->manages_accounts);
    }
}
