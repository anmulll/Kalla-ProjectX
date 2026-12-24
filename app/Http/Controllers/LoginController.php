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
        return Inertia::render('login', [
            'accounts' => config('projectx.demo')
                ? User::with('unit')->whereIn('email', DemoData::QUICK_LOGIN)->get()
                    ->sortBy(fn (User $u) => array_search($u->email, DemoData::QUICK_LOGIN, true))->values()
                    ->map(fn (User $u) => ['email' => $u->email, 'name' => $u->name, 'role' => $u->role->label(), 'unit' => $u->unit?->name])
                : [],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $credentials = $request->validate(['email' => 'required|email', 'password' => 'required|string']);
        $key = Str::lower($credentials['email']).'|'.$request->ip();

        if (RateLimiter::tooManyAttempts($key, 5)) {
            throw ValidationException::withMessages(['email' => 'Terlalu banyak percobaan. Coba lagi dalam '.RateLimiter::availableIn($key).' detik.']);
        }
        if (! Auth::attempt($credentials)) {
            RateLimiter::hit($key);
            throw ValidationException::withMessages(['email' => 'Email atau kata sandi salah.']);
        }

        RateLimiter::clear($key);
        $request->session()->regenerate();

        return redirect()->intended('/');
    }

    public function quick(Request $request): RedirectResponse
    {
        abort_unless(config('projectx.demo'), 404);
        $email = $request->validate(['email' => ['required', 'in:'.implode(',', DemoData::QUICK_LOGIN)]])['email'];

        Auth::login(User::where('email', $email)->firstOrFail());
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
