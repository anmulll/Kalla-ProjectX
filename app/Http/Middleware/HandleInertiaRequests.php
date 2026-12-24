<?php

namespace App\Http\Middleware;

use App\Enums\ApprovalStatus;
use App\Enums\Role;
use App\Models\Approval;
use App\Models\Project;
use App\Models\User;
use App\Support\DemoData;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    public function share(Request $request): array
    {
        $user = $request->user();

        return [
            ...parent::share($request),
            'demo' => config('projectx.demo'),
            'today' => today()->toDateString(),
            'message' => fn () => $request->session()->get('message'),
            // Akun contoh untuk masuk cepat, akun alur demo lebih dulu. Kosong di luar mode demo.
            // Dikirim sekali saja, tidak ikut setiap penyegaran otomatis.
            'accounts' => Inertia::once(fn () => config('projectx.demo')
                ? User::with('unit')->whereIn('email', DemoData::emails())->orderBy('unit_id')->orderBy('id')->get()
                    ->sortBy(fn (User $u) => ($i = array_search($u->email, DemoData::QUICK_LOGIN, true)) === false ? 99 : $i)->values()
                    ->map(fn (User $u) => [
                        'email' => $u->email, 'name' => $u->name, 'role' => $u->role->label(), 'unit' => $u->unit?->name,
                        'story' => in_array($u->email, DemoData::QUICK_LOGIN, true),
                    ])
                : []),
            'user' => $user ? [
                'id' => $user->id,
                'name' => $user->name,
                'role' => $user->role->value,
                'roleLabel' => $user->role->label(),
                'unit' => $user->unit?->name,
                'canPropose' => $user->can('create', Project::class),
                // Pengajuan yang menunggu keputusan pengguna ini.
                'toDecide' => match ($user->role) {
                    Role::Direksi => Approval::where('status', ApprovalStatus::Menunggu)->where('type', 'proyek_baru')->count(),
                    Role::KepalaUnit => Approval::where('status', ApprovalStatus::Menunggu)->where('type', '!=', 'proyek_baru')
                        ->whereHas('project', fn ($q) => $q->where('unit_id', $user->unit_id))->count(),
                    default => 0,
                },
            ] : null,
        ];
    }
}
