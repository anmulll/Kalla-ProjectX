<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Support\DemoData;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class LoginController extends Controller
{
    public function create(): Response
    {
        return Inertia::render('login');
    }

    public function store(Request $request): RedirectResponse
    {
        $credentials = $request->validate(['email' => 'required|email', 'password' => 'required|string']);
        $key = Str::lower($credentials['email']).'|'.$request->ip();
        // Batas per alamat longgar, karena satu kantor bisa memakai alamat yang sama. Hanya percobaan yang gagal dihitung.
        $address = 'masuk|'.$request->ip();

        foreach ([$key => 5, $address => 30] as $limited => $most) {
            if (RateLimiter::tooManyAttempts($limited, $most)) {
                throw ValidationException::withMessages(['email' => 'Terlalu banyak percobaan. Coba lagi dalam '.RateLimiter::availableIn($limited).' detik.']);
            }
        }
        if (! Auth::attemptWhen($credentials, fn (User $user) => ! $user->disabled_at)) {
            RateLimiter::hit($key);
            RateLimiter::hit($address);
            // Hanya yang tahu kata sandinya yang diberi tahu bahwa akunnya nonaktif.
            throw ValidationException::withMessages(['email' => Auth::validate($credentials) ? 'Akun ini dinonaktifkan. Hubungi pengelola akun.' : 'Email atau kata sandi salah.']);
        }

        RateLimiter::clear($key);
        $request->session()->regenerate();

        return redirect()->intended('/');
    }

    public function quick(Request $request): RedirectResponse
    {
        abort_unless(config('projectx.demo'), 404);
        $email = $request->validate(['email' => ['required', 'in:'.implode(',', DemoData::emails())]])['email'];

        Auth::login(User::active()->where('email', $email)->firstOrFail());
        $request->session()->regenerate();

        return redirect('/');
    }

    public function destroy(Request $request): RedirectResponse
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect('/masuk');
    }
}
