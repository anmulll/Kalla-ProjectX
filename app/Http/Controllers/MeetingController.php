<?php

namespace App\Http\Controllers;

use App\Models\CalendarEvent;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use App\Support\Present;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/** Satu meeting proyek: notulen, keputusan, dan tugas tindak lanjutnya. */
class MeetingController extends Controller
{
    public function show(Request $request, Project $project, CalendarEvent $event): Response
    {
        Gate::authorize('view', $project);
        abort_unless($event->type === 'meeting', 404);
        $user = $request->user();
        $manage = $user->can('manage', $project);
        $schedule = $user->can('addEvent', $project);
        $project->load(['manager', 'members']);

        return Inertia::render('meeting', [
            'project' => [
                'id' => $project->id, 'name' => $project->name,
                'start' => $project->start_date->toDateString(), 'end' => $project->end_date->toDateString(), 'team' => Present::team($project),
            ],
            'meeting' => Present::event($event->setRelation('project', $project)->load(['creator', 'attendees']), $user) + [
                'minutes' => $event->minutes, 'revision' => $event->revision(), 'decisions' => $event->decisionLines(),
                'author' => $event->minutesAuthor?->name, 'minutesAt' => $event->minutes_at?->format('Y-m-d H:i'),
            ],
            'tasks' => $event->tasks()->with(['assignee', 'dependencies'])->orderBy('id')->get()
                ->map(fn (Task $t) => Present::task($t->setRelation('project', $project), $user) + ['decision' => $t->decision]),
            'others' => $manage ? $project->tasks()->orderBy('start_date')->orderBy('id')->get()->map(Present::taskChoice(...)) : [],
            'phases' => $manage ? $project->tasks()->orderBy('start_date')->pluck('phase')->unique()->values() : [],
            'people' => $schedule ? User::active()->orderBy('name')->get()->map(Present::person(...)) : [],
            'canWrite' => $schedule && $event->starts_at->isPast(),
            'canManage' => $manage,
        ]);
    }

    /** Ditulis oleh yang boleh menjadwalkan meeting, setelah meetingnya dimulai. */
    public function minutes(Request $request, Project $project, CalendarEvent $event): RedirectResponse
    {
        Gate::authorize('addEvent', $project);
        abort_unless($event->type === 'meeting', 404);
        if ($event->starts_at->isFuture()) {
            throw ValidationException::withMessages(['minutes' => 'Notulen bisa ditulis setelah meeting dimulai.']);
        }
        $data = $request->validate([
            'minutes' => 'required|string|max:10000',
            'revision' => 'nullable|string',
            'decisions' => 'array|max:30',
            // Sama dengan batas judul tugas, karena keputusan bisa langsung menjadi tugas.
            'decisions.*' => 'required|string|max:255',
        ], attributes: ['minutes' => 'ringkasan pembahasan', 'decisions' => 'keputusan', 'decisions.*' => 'keputusan']);

        DB::transaction(function () use ($event, $project, $data, $request) {
            $user = $request->user();
            $event = CalendarEvent::whereKey($event->id)->lockForUpdate()->firstOrFail();
            if ($event->revision() !== ($data['revision'] ?? null)) {
                throw ValidationException::withMessages(['minutes' => "Notulen ini baru saja disimpan {$event->minutesAuthor?->name}. Salin tulisan Anda, buka lagi formulirnya, lalu gabungkan."]);
            }
            $first = ! $event->minutes_at;
            $event->fill(['minutes' => $data['minutes'], 'decisions' => implode("\n", array_unique(preg_replace('/\s+/', ' ', $data['decisions'] ?? []))) ?: null]);
            if (! $first && ! $event->isDirty()) {
                return;
            }
            $event->fill(['minutes_by' => $user->id, 'minutes_at' => now()])->save();
            $event->setRelation('project', $project);
            // Peserta diberi tahu sekali saja. Perbaikan berikutnya cukup tercatat di riwayat.
            $first ? $event->recordMinutes($user) : $project->log($user, 'meeting', "memperbarui notulen $event->title", $event->decisions);
        });

        return back()->with('message', 'Notulen disimpan.');
    }
}
