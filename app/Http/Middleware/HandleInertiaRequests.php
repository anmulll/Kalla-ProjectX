<?php

namespace App\Http\Middleware;

use App\Enums\ApprovalStatus;
use App\Enums\Role;
use App\Models\Approval;
use App\Models\Project;
use Illuminate\Http\Request;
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
