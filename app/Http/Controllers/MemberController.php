<?php

namespace App\Http\Controllers;

use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Notice;
use App\Models\Project;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class MemberController extends Controller
{
    private const DUTY = 'nullable|string|max:60';

    public function store(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('manage', $project);
        $data = $request->validate([
            'user_id' => ['required', Rule::exists('users', 'id')->whereIn('role', [Role::Manajer->value, Role::Anggota->value])->whereNull('disabled_at')],
            'duty' => self::DUTY,
        ]);
        DB::transaction(function () use ($project, $data, $request) {
            $changes = $project->members()->syncWithoutDetaching([$data['user_id'] => ['duty' => $data['duty'] ?? null]]);
            if ($changes['attached']) {
                $project->log($request->user(), 'tim', 'menambahkan '.User::find($data['user_id'])->name.' ke tim', $data['duty'] ?? null);
                Notice::send([$data['user_id']], $request->user(), 'tim', "Anda masuk tim $project->name", $data['duty'] ?? null, "/proyek/$project->id", $project);
            }
        });

        return back()->with('message', 'Anggota ditambahkan ke tim.');
    }

    public function update(Request $request, Project $project, User $member): RedirectResponse
    {
        Gate::authorize('manage', $project);
        $data = $request->validate(['duty' => self::DUTY]);
        $project->members()->updateExistingPivot($member->id, ['duty' => $data['duty'] ?? null]);

        return back()->with('message', "Peran $member->name disimpan.");
    }

    public function destroy(Request $request, Project $project, User $member): RedirectResponse
    {
        Gate::authorize('manage', $project);
        $error = match (true) {
            $member->id === $project->manager_id => 'Manajer proyek tidak bisa dikeluarkan.',
            $project->tasks()->where('assignee_id', $member->id)->where('status', '!=', TaskStatus::Selesai)->exists() => "$member->name masih memegang tugas. Alihkan tugasnya lebih dulu.",
            $project->risks()->where('owner_id', $member->id)->where('status', '!=', 'ditutup')->exists() => "$member->name masih memegang risiko. Alihkan risikonya lebih dulu.",
            default => null,
        };
        if ($error) {
            throw ValidationException::withMessages(['member' => $error]);
        }
        DB::transaction(function () use ($project, $member, $request) {
            $project->members()->detach($member);
            $project->log($request->user(), 'tim', "mengeluarkan $member->name dari tim");
            // Proyeknya tidak terlihat lagi, begitu juga notifikasinya.
            Notice::where('project_id', $project->id)->where('user_id', $member->id)->delete();
        });

        return back()->with('message', "$member->name dikeluarkan dari tim.");
    }
}
