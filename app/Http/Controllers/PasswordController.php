<?php

namespace App\Http\Controllers;

use App\Models\AccountLog;
use Closure;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;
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
        $data = $request->validate([
            // Yang baru masuk dengan kata sandi sementara tidak perlu mengetiknya lagi.
            'current_password' => $forced ? 'exclude' : ['required', 'current_password'],
            'password' => ['required', 'string', 'max:72', 'confirmed', Password::min(8)->letters()->numbers(), function (string $key, mixed $value, Closure $fail) use ($user) {
                if (is_string($value) && Hash::check($value, $user->password)) {
                    $fail('Pakai kata sandi yang berbeda dari yang sekarang.');
                }
            }],
        ]);
        DB::transaction(function () use ($user, $data) {
            $user->forceFill(['password' => $data['password'], 'must_change_password' => false])->save();
            AccountLog::record($user, 'mengganti kata sandinya sendiri');
        });
        $request->session()->regenerate();

        return ($forced ? redirect('/') : back())->with('message', 'Kata sandi baru disimpan. Perangkat lain dikeluarkan.');
    }
}
