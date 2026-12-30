<?php

namespace App\Http\Controllers;

use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Models\CalendarEvent;
use App\Models\Notice;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use App\Support\Present;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class CalendarController extends Controller
{
    private const RULES = [
        'title' => 'required|string|max:255',
        'starts_at' => 'required|date_format:Y-m-d\TH:i|after:2000-01-01|before:2100-01-01',
        'ends_at' => 'required|date_format:Y-m-d\TH:i|after:starts_at|before:2100-01-01',
        'location' => 'nullable|string|max:255',
        'attendees' => 'array|max:200',
        'attendees.*' => 'integer|exists:users,id',
    ];

    public function index(Request $request): Response
    {
        $user = $request->user();
        $asked = $request->query('bulan');
        $month = is_string($asked) && preg_match('/^20\d\d-(0[1-9]|1[0-2])$/', $asked)
            ? Carbon::parse("$asked-01") : today()->startOfMonth();
        // Kotak kalender selalu mulai Senin dan berakhir Minggu.
        $from = $month->copy()->startOfWeek();
        $to = $month->copy()->endOfMonth()->endOfWeek();

        $projects = Project::visibleTo($user)->whereIn('status', [ProjectStatus::Persiapan, ProjectStatus::Berjalan])->with('members')->orderBy('name')->get()
            ->filter(fn (Project $p) => $user->can('addEvent', $p))->values();
        $general = $user->can('create', CalendarEvent::class);

        return Inertia::render('calendar', [
            'month' => $month->format('Y-m'),
            'events' => CalendarEvent::visibleTo($user)->where('starts_at', '<=', $to)->where('ends_at', '>=', $from)
                ->with(['project', 'creator', 'attendees'])->orderBy('starts_at')->get()
                ->map(fn (CalendarEvent $e) => Present::event($e, $user)),
            'deadlines' => Task::open()->whereBetween('due_date', [$from, $to])
                ->whereHas('project', fn ($q) => $q->visibleTo($user))
                ->when($user->role === Role::Anggota, fn ($q) => $q->where('assignee_id', $user->id))
                ->with(['project', 'assignee', 'dependencies'])->orderBy('due_date')->get()
                ->map(fn (Task $t) => Present::task($t, $user)),
            // Timnya dipakai form untuk mencentang peserta begitu proyeknya dipilih.
            'projects' => $projects->map(fn (Project $p) => $p->only('id', 'name') + ['team' => Present::team($p)->pluck('id')]),
            'canCreateGeneral' => $general,
            'people' => $general || $projects->isNotEmpty() ? User::active()->orderBy('name')->get()->map(Present::person(...)) : [],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        if ($request->filled('project_id')) {
            Gate::authorize('addEvent', Project::findOrFail($request->integer('project_id')));
        } else {
            Gate::authorize('create', CalendarEvent::class);
        }

        $data = $request->validate([
            'project_id' => 'nullable|integer',
            'type' => ['required', Rule::in(['meeting', 'event'])],
        ] + self::RULES);

        DB::transaction(function () use ($data, $request) {
            $event = CalendarEvent::create([...collect($data)->except('attendees'), 'created_by' => $request->user()->id]);
            $event->attendees()->sync($data['attendees'] ?? []);
            $event->project?->log($request->user(), 'meeting', "menjadwalkan $event->type $event->title", $event->when());
            $event->notify($data['attendees'] ?? [], $request->user(), "Undangan $event->type: $event->title");
        });

        return back()->with('message', 'Event ditambahkan ke calendar.');
    }

    /** Jenis dan proyek acara tetap. */
    public function update(Request $request, CalendarEvent $event): RedirectResponse
    {
        Gate::authorize('update', $event);
        $data = $request->validate(self::RULES);

        DB::transaction(function () use ($data, $event, $request) {
            $event->fill(collect($data)->except('attendees')->all());
            $moved = $event->isDirty(['starts_at', 'ends_at', 'location']);
            $event->save();
            $changes = $event->attendees()->sync($data['attendees'] ?? []);
            $event->notify($changes['attached'], $request->user(), "Undangan $event->type: $event->title");
            if ($moved) {
                $event->project?->log($request->user(), 'meeting', "mengubah jadwal $event->type $event->title", $event->when());
                $event->notify(array_diff($data['attendees'] ?? [], $changes['attached']), $request->user(), "Jadwal $event->type berubah: $event->title");
            }
        });

        return back()->with('message', 'Jadwal diperbarui.');
    }

    public function destroy(Request $request, CalendarEvent $event): RedirectResponse
    {
        Gate::authorize('delete', $event);
        DB::transaction(function () use ($event, $request) {
            $attendees = $event->attendees->modelKeys();
            $upcoming = $event->ends_at->isFuture();
            Notice::where('url', "/proyek/$event->project_id/meeting/$event->id")->delete();
            $event->delete();
            $event->project?->log($request->user(), 'meeting', ($upcoming ? 'membatalkan' : 'menghapus')." $event->type $event->title", $event->when());
            if ($upcoming) {
                $event->notify($attendees, $request->user(), ucfirst($event->type)." dibatalkan: $event->title");
            }
        });

        // Bila dihapus dari halaman meeting itu sendiri, alamatnya sudah tidak ada.
        $page = "/proyek/$event->project_id/meeting";
        $back = parse_url(url()->previous(), PHP_URL_PATH) === "$page/$event->id" ? redirect($page) : back();

        return $back->with('message', 'Event dihapus.');
    }
}
