<?php

namespace App\Http\Controllers;

use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Project;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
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
            'user_id' => ['required', Rule::exists('users', 'id')->whereIn('role', [Role::Manajer->value, Role::Anggota->value])],
            'duty' => self::DUTY,
        ]);
        $project->members()->syncWithoutDetaching([$data['user_id'] => ['duty' => $data['duty'] ?? null]]);

        return back()->with('message', 'Anggota ditambahkan ke tim.');
    }

    public function update(Request $request, Project $project, User $member): RedirectResponse
    {
        Gate::authorize('manage', $project);
        $data = $request->validate(['duty' => self::DUTY]);
        $project->members()->updateExistingPivot($member->id, ['duty' => $data['duty'] ?? null]);

        return back()->with('message', "Peran $member->name disimpan.");
    }

    public function destroy(Project $project, User $member): RedirectResponse
    {
        Gate::authorize('manage', $project);
        $error = match (true) {
            $member->id === $project->manager_id => 'Manajer proyek tidak bisa dikeluarkan.',
            $project->tasks()->where('assignee_id', $member->id)->where('status', '!=', TaskStatus::Selesai)->exists() => "$member->name masih memegang tugas. Alihkan tugasnya lebih dulu.",
            default => null,
        };
        if ($error) {
            throw ValidationException::withMessages(['member' => $error]);
        }
        $project->members()->detach($member);

        return back()->with('message', "$member->name dikeluarkan dari tim.");
    }
}
