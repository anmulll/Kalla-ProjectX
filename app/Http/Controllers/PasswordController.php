<?php

namespace App\Http\Controllers;

use App\Models\AccountLog;
use Closure;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/** Kata sandi milik pengguna yang sedang masuk. */
class PasswordController extends Controller
{
    /** Hanya untuk yang masih memakai kata sandi sementara. Yang lain mengganti lewat menu samping. */
    public function edit(Request $request): Response|RedirectResponse
    {
        return $request->user()->must_change_password ? Inertia::render('password') : redirect('/');
    }

    public function update(Request $request): RedirectResponse
    {
        $user = $request->user();
        $forced = $user->must_change_password;
        // Sesi yang ditinggal terbuka tidak boleh dipakai menebak kata sandinya. Yang dengan kata sandi sementara tidak perlu mengetiknya lagi.
        if (! $forced) {
            $key = "sandi:$user->id";
            if (RateLimiter::hit($key) > 5) {
                throw ValidationException::withMessages(['current_password' => 'Terlalu banyak percobaan. Coba lagi dalam '.RateLimiter::availableIn($key).' detik.']);
            }
            $request->validate(['current_password' => ['required', 'current_password']]);
            RateLimiter::clear($key);
        }
        $data = $request->validate([
            'password' => ['required', 'string', 'max:72', 'confirmed', Password::min(8)->letters()->numbers(), function (string $key, mixed $value, Closure $fail) use ($user) {
                if (is_string($value) && Hash::check($value, $user->password)) {
                    $fail('Pakai password yang berbeda dari password saat ini.');
                }
            }],
        ]);
        DB::transaction(function () use ($user, $data) {
            $user->forceFill(['password' => $data['password'], 'must_change_password' => false])->save();
            AccountLog::record($user, 'mengganti password-nya sendiri');
        });
        $request->session()->regenerate();

        return ($forced ? redirect('/') : back())->with('message', 'Password baru disimpan. Device lain di-logout.');
    }
}
