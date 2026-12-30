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
        // Tidak ada yang sedang masuk: halaman milik orang sebelumnya tidak boleh bisa dibuka lagi lewat tombol Back.
        Inertia::clearHistory();

        return Inertia::render('login');
    }

    public function store(Request $request): RedirectResponse
    {
        $credentials = $request->validate(['email' => 'required|email', 'password' => 'required|string']);
        // Huruf besar dan aksen tetap menuju akun yang sama, jadi disamakan dulu.
        $email = Str::transliterate(Str::lower($credentials['email']));
        $key = $email.'|'.$request->ip();
        // Menahan tebakan satu akun dari banyak alamat. shortcut: orang lain bisa membuat akun ini terkunci 10 menit; pakai CAPTCHA bila itu terjadi.
        $account = "akun|$email";
        // Batas per alamat longgar, karena satu kantor bisa memakai alamat yang sama. Hanya percobaan yang gagal dihitung.
        $address = 'masuk|'.$request->ip();
        $stop = fn (string $limited) => throw ValidationException::withMessages(['email' => 'Terlalu banyak percobaan. Coba lagi dalam '.RateLimiter::availableIn($limited).' detik.']);

        if (RateLimiter::tooManyAttempts($address, 30)) {
            $stop($address);
        }
        // Dihitung sebelum kata sandinya diperiksa, supaya permintaan serentak tidak lolos semua. Dihapus lagi bila berhasil.
        foreach ([[$key, 5, 60], [$account, 20, 600]] as [$limited, $most, $seconds]) {
            if (RateLimiter::hit($limited, $seconds) > $most) {
                $stop($limited);
            }
        }
        if (! Auth::attemptWhen($credentials, fn (User $user) => ! $user->disabled_at)) {
            RateLimiter::hit($address);
            // Hanya yang tahu kata sandinya yang diberi tahu bahwa akunnya nonaktif.
            throw ValidationException::withMessages(['email' => Auth::validate($credentials) ? 'Akun ini dinonaktifkan. Hubungi admin akun.' : 'Email atau password salah.']);
        }

        RateLimiter::clear($key);
        RateLimiter::clear($account);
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
