<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/** Akun nonaktif langsung dikeluarkan. Yang memakai kata sandi sementara harus membuat kata sandi sendiri dulu. */
class EnsureAccountReady
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if ($user->disabled_at) {
            Auth::logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            throw new AuthenticationException(redirectTo: '/masuk');
        }
        if ($user->must_change_password && ! $request->is('kata-sandi', 'keluar', 'denyut')) {
            return redirect('/kata-sandi');
        }

        // Halaman dan berkas milik akun tidak disimpan browser, supaya tidak terbuka lagi sesudah logout di komputer bersama.
        $response = $next($request);
        // Kecuali foto unggahan, yang punya ETag dan mengatur cache-nya sendiri (lihat Files::open).
        if (! $response->headers->has('ETag')) {
            $response->headers->set('Cache-Control', 'private, no-store');
        }

        return $response;
    }
}
