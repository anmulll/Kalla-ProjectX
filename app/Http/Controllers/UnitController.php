<?php

namespace App\Http\Controllers;

use App\Models\AccountLog;
use App\Models\Unit;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/** Hanya untuk yang diberi izin mengelola akun, lihat rute /akun/unit. */
class UnitController extends Controller
{
    private const USES = ['users' => 'akun', 'projects' => 'proyek', 'templates' => 'template'];

    public function index(): Response
    {
        return Inertia::render('units', [
            'units' => Unit::withCount([...array_keys(self::USES), 'users as active_count' => fn ($q) => $q->active()])->orderBy('sector')->orderBy('name')->get()->map(fn (Unit $u) => [
                'id' => $u->id, 'name' => $u->name, 'sector' => $u->sector, 'people' => $u->active_count, 'projects' => $u->projects_count,
                'uses' => $this->uses($u),
            ]),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $this->validated($request);
        DB::transaction(function () use ($data, $request) {
            $unit = Unit::create($data);
            AccountLog::record($request->user(), "menambahkan unit $unit->name", "Sektor $unit->sector");
        });

        return back()->with('message', 'Unit ditambahkan.');
    }

    public function update(Request $request, Unit $unit): RedirectResponse
    {
        $data = $this->validated($request, $unit);
        DB::transaction(function () use ($data, $request, $unit) {
            [$name, $sector] = [$unit->name, $unit->sector];
            $unit->update($data);
            $changes = array_filter([
                $unit->wasChanged('name') ? "Nama $name menjadi $unit->name" : null,
                $unit->wasChanged('sector') ? "Sektor $sector menjadi $unit->sector" : null,
            ]);
            if ($changes) {
                AccountLog::record($request->user(), "mengubah unit $name", implode("\n", $changes));
            }
        });

        return back()->with('message', 'Unit disimpan.');
    }

    public function destroy(Request $request, Unit $unit): RedirectResponse
    {
        if ($uses = $this->uses($unit->loadCount(array_keys(self::USES)))) {
            throw ValidationException::withMessages(['unit' => "$unit->name masih dipakai $uses."]);
        }
        DB::transaction(function () use ($request, $unit) {
            $unit->delete();
            AccountLog::record($request->user(), "menghapus unit $unit->name");
        });

        return back()->with('message', 'Unit dihapus.');
    }

    /** Misalnya "3 akun dan 1 proyek". Kosong bila unitnya bisa dihapus. */
    private function uses(Unit $unit): string
    {
        return collect(self::USES)->map(fn (string $label, string $key) => $unit->{"{$key}_count"} ? $unit->{"{$key}_count"}." $label" : null)->filter()->join(', ', ' dan ');
    }

    private function validated(Request $request, ?Unit $unit = null): array
    {
        return $request->validate(
            ['name' => ['required', 'string', 'max:100', Rule::unique('units')->ignore($unit)], 'sector' => 'required|string|max:60'],
            ['name.unique' => 'Nama unit ini sudah ada.'],
        );
    }
}
