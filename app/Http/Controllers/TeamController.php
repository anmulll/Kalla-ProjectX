<?php

namespace App\Http\Controllers;

use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Models\AccountLog;
use App\Models\Project;
use App\Models\User;
use App\Support\Workload;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

/** Beban kerja tim ICT dalam jam. Wakil unit tidak melihatnya. */
class TeamController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user();
        abort_if($user->role === Role::Pengguna, 403);
        $people = self::people($user);

        return Inertia::render('team', [
            'days' => $days = Workload::days(10),
            'people' => Workload::of($people->get(), $user, $days),
            'canSetHours' => $user->can('atur-ruang-kerja'),
        ]);
    }

    /** Orang ICT yang bebannya boleh dilihat: Kepala ICT melihat semua, yang lain rekan setim di proyek berjalan. */
    public static function people(User $user): Builder
    {
        return User::active()->whereIn('role', [Role::Manajer, Role::Anggota])->orderBy('name')
            ->when($user->role !== Role::KepalaIct, fn ($all) => $all->where(fn ($q) => $q->whereKey($user->id)
                ->orWhereHas('projects', fn ($p) => $p->whereIn('projects.id', Project::visibleTo($user)->where('status', ProjectStatus::Berjalan)->select('id')))));
    }

    public function hours(Request $request, User $person): RedirectResponse
    {
        abort_unless($request->user()->can('atur-ruang-kerja') && $person->role->joinsTeams(), 403);
        $data = $request->validate(['weekly_hours' => 'required|integer|between:1,60'], attributes: ['weekly_hours' => 'jam kerja']);
        DB::transaction(function () use ($request, $person, $data) {
            $old = $person->weekly_hours;
            $person->forceFill($data)->save();
            if ($person->wasChanged('weekly_hours')) {
                AccountLog::record($request->user(), "mengubah jam kerja $person->name", "$old jam menjadi $person->weekly_hours jam per minggu");
            }
        });

        return back()->with('message', "Jam kerja $person->name disimpan.");
    }
}
