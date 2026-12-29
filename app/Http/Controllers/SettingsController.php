<?php

namespace App\Http\Controllers;

use App\Enums\Role;
use App\Models\AccountLog;
use App\Models\Project;
use App\Models\User;
use App\Support\Reminders;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/** Tampilan dan peringatan untuk diri sendiri; ruang kerja, warna proyek, dan jam anggota untuk pengaturnya. */
class SettingsController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user();
        $admin = $user->can('atur-ruang-kerja');

        return Inertia::render('settings', [
            'canAdmin' => $admin,
            // Wakil unit tidak memegang tugas, jadi tidak ada peringatan untuknya.
            'alerts' => $user->role === Role::Pengguna ? null : array_values(array_diff(Reminders::ALERTS, $user->muted_alerts ?? [])),
            'projects' => $admin ? Project::visibleTo($user)->orderBy('name')->get()->map(fn (Project $p) => ['id' => $p->id, 'name' => $p->name, 'color' => $p->colour()]) : [],
            'members' => $admin ? User::active()->whereIn('role', [Role::Manajer, Role::Anggota])->orderBy('name')->get()
                ->map(fn (User $u) => ['id' => $u->id, 'name' => $u->name, 'role' => $u->role->label(), 'weekly' => $u->weekly_hours]) : [],
        ]);
    }

    public function workspace(Request $request): RedirectResponse
    {
        Gate::authorize('atur-ruang-kerja');
        $data = $request->validate(['workspace' => 'required|string|max:60', 'week_start' => ['required', Rule::in([0, 1])]], attributes: ['workspace' => 'nama ruang kerja', 'week_start' => 'awal minggu']);
        DB::transaction(function () use ($request, $data) {
            foreach ($data as $key => $value) {
                DB::table('settings')->updateOrInsert(['key' => $key], ['value' => $value]);
            }
            AccountLog::record($request->user(), 'mengubah pengaturan ruang kerja', $data['workspace']);
        });

        return back()->with('message', 'Pengaturan ruang kerja disimpan.');
    }

    public function alerts(Request $request): RedirectResponse
    {
        $data = $request->validate(['alerts' => 'present|array', 'alerts.*' => Rule::in(Reminders::ALERTS)]);
        $request->user()->forceFill(['muted_alerts' => array_values(array_diff(Reminders::ALERTS, $data['alerts']))])->save();

        return back();
    }

    public function colour(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('atur-ruang-kerja');
        Gate::authorize('view', $project);
        $project->forceFill($request->validate(['color' => 'required|integer|between:1,5']))->save();

        return back();
    }
}
