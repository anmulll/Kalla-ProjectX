<?php

namespace App\Http\Controllers;

use App\Enums\Role;
use App\Models\AccountLog;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/** Hanya untuk yang diberi izin mengelola akun, lihat rute /akun. */
class AccountController extends Controller
{
    private const LOGS = 200;

    public function index(): Response
    {
        return Inertia::render('accounts', [
            'people' => User::with('unit')->withHeld()->orderBy('name')->get()->map(fn (User $u) => [
                'id' => $u->id, 'name' => $u->name, 'email' => $u->email,
                'role' => $u->role->value, 'roleLabel' => $u->role->label(),
                'unitId' => $u->unit_id, 'unit' => $u->unit?->name, 'sector' => $u->unit?->sector,
                'manages' => $u->manages_accounts, 'active' => ! $u->disabled_at, 'temporary' => $u->must_change_password,
                'held' => $u->held(),
            ]),
            'units' => Unit::orderBy('name')->get(['id', 'name', 'sector']),
            'roles' => array_map(fn (Role $r) => ['value' => $r->value, 'label' => $r->label(), 'needsUnit' => $r->needsUnit()], Role::cases()),
        ]);
    }

    public function history(): Response
    {
        return Inertia::render('account-history', [
            'logs' => AccountLog::with('user')->latest('id')->limit(self::LOGS)->get()->map(fn (AccountLog $l) => [
                'id' => $l->id, 'user' => $l->user?->name ?? 'Perintah di server', 'text' => $l->text, 'detail' => $l->detail, 'at' => $l->created_at->toIso8601String(),
            ]),
            'limit' => self::LOGS,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $account = new User;
        $account->forceFill($this->validated($request));
        $password = $account->issuePassword();
        DB::transaction(function () use ($account, $request) {
            $account->save();
            AccountLog::record($request->user(), "menambahkan akun $account->name", implode(', ', array_filter([
                $account->email, $account->role->label(), $account->unit?->name, $account->manages_accounts ? 'pengelola akun' : null,
            ])));
        });

        return $this->issued($account, $password);
    }

    public function update(Request $request, User $account): RedirectResponse
    {
        $data = $this->validated($request, $account);
        $this->change($account, function (User $account) use ($data, $request) {
            $old = (clone $account)->load('unit');
            $account->forceFill($data);
            $held = $old->held();
            if ($account->isDirty('role') && array_filter($held)) {
                $this->reject('role', $old->heldText());
            }
            if ($account->isDirty('unit_id') && $held['projects']) {
                $this->reject('unit_id', $old->heldText());
            }
            $changes = $this->changes($old, $account);
            $account->save();
            if (! $account->role->joinsTeams()) {
                $account->leaveOpenTeams($request->user());
            }
            if ($changes) {
                AccountLog::record($request->user(), "mengubah akun $old->name", implode("\n", $changes));
            }
        }, 'role');

        return back()->with('message', 'Perubahan akun disimpan.');
    }

    public function disable(Request $request, User $account): RedirectResponse
    {
        abort_if($account->is($request->user()), 403);
        $this->change($account, function (User $account) use ($request) {
            if ($account->disabled_at) {
                return;
            }
            if (array_filter($account->held())) {
                $this->reject('account', $account->heldText());
            }
            $account->forceFill(['disabled_at' => now()])->save();
            AccountLog::record($request->user(), "menonaktifkan akun $account->name");
        }, 'account');

        return back()->with('message', "Akun $account->name dinonaktifkan.");
    }

    public function enable(Request $request, User $account): RedirectResponse
    {
        if ($account->disabled_at) {
            DB::transaction(function () use ($account, $request) {
                $account->forceFill(['disabled_at' => null])->save();
                AccountLog::record($request->user(), "mengaktifkan lagi akun $account->name");
            });
        }

        return back()->with('message', "Akun $account->name aktif lagi.");
    }

    /** Untuk yang lupa kata sandinya. Perangkat yang sedang memakai akun itu langsung keluar. */
    public function password(Request $request, User $account): JsonResponse
    {
        abort_if($account->is($request->user()), 403);
        $password = $account->issuePassword();
        DB::transaction(function () use ($account, $request) {
            $account->save();
            AccountLog::record($request->user(), "membuat kata sandi sementara untuk $account->name");
        });

        return $this->issued($account, $password);
    }

    /** Langsung menjadi jawaban tombolnya, bukan lewat sesi. Pesan di sesi bisa terambil oleh penyegaran layar, dan kata sandi ini tidak bisa dilihat lagi. */
    private function issued(User $account, string $password): JsonResponse
    {
        return response()->json(['name' => $account->name, 'email' => $account->email, 'password' => $password]);
    }

    /** Setelah perubahan harus tetap ada Direksi dan pengelola yang aktif. Barisnya dikunci supaya dua pengelola tidak saling menonaktifkan. */
    private function change(User $account, callable $apply, string $errorKey): void
    {
        DB::transaction(function () use ($account, $apply, $errorKey) {
            User::where('role', Role::Direksi)->orWhere('manages_accounts', true)->lockForUpdate()->get(['id']);
            $account->refresh();
            $wasDirector = $account->role === Role::Direksi && ! $account->disabled_at;
            $apply($account);
            if ($wasDirector && ! User::active()->where('role', Role::Direksi)->exists()) {
                $this->reject($errorKey, 'Harus ada minimal satu Direksi yang aktif.');
            }
            if (! User::active()->where('manages_accounts', true)->exists()) {
                $this->reject('account', 'Harus ada minimal satu pengelola akun yang aktif.');
            }
        });
    }

    private function reject(string $key, string $message): never
    {
        throw ValidationException::withMessages([$key => $message]);
    }

    private function validated(Request $request, ?User $account = null): array
    {
        $request->merge(['email' => Str::lower(trim((string) $request->string('email')))]);
        $rules = ['name' => 'required|string|max:100', 'email' => ['required', 'email', 'max:255', Rule::unique('users')->ignore($account)]];
        // Peran, unit, dan izin milik sendiri hanya bisa diubah pengelola lain.
        if (! $account?->is($request->user())) {
            $rules += [
                'role' => ['required', Rule::enum(Role::class)],
                'unit_id' => [Rule::requiredIf(fn () => (bool) Role::tryFrom((string) $request->string('role'))?->needsUnit()), 'nullable', 'integer', 'exists:units,id'],
                'manages_accounts' => 'required|boolean',
            ];
        }
        $data = $request->validate($rules, ['email.unique' => 'Email ini sudah dipakai akun lain.']);
        if (isset($data['role'])) {
            $data['role'] = Role::from($data['role']);
            $data['unit_id'] = $data['role']->needsUnit() ? (int) $data['unit_id'] : null;
            $data['manages_accounts'] = (bool) $data['manages_accounts'];
        }

        return $data;
    }

    /** @return list<string> */
    private function changes(User $old, User $new): array
    {
        $unit = fn (?int $id) => $id ? Unit::find($id)->name : 'tanpa unit';

        return array_values(array_filter([
            $new->isDirty('name') ? "Nama $old->name menjadi $new->name" : null,
            $new->isDirty('email') ? "Email $old->email menjadi $new->email" : null,
            $new->isDirty('role') ? "Peran {$old->role->label()} menjadi {$new->role->label()}" : null,
            $new->isDirty('unit_id') ? "Unit {$unit($old->unit_id)} menjadi {$unit($new->unit_id)}" : null,
            $new->isDirty('manages_accounts') ? ($new->manages_accounts ? 'Dijadikan pengelola akun' : 'Tidak lagi menjadi pengelola akun') : null,
        ]));
    }
}
