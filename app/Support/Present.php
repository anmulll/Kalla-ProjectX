<?php

namespace App\Support;

use App\Enums\ApprovalStatus;
use App\Enums\ApprovalType;
use App\Enums\TaskStatus;
use App\Models\Approval;
use App\Models\CalendarEvent;
use App\Models\Document;
use App\Models\Expense;
use App\Models\Project;
use App\Models\ProjectLog;
use App\Models\Risk;
use App\Models\Task;
use App\Models\TaskLog;
use App\Models\User;
use Illuminate\Support\Collection;

/** Bentuk data yang dikirim ke halaman. Hanya kolom di sini yang sampai ke browser. */
class Present
{
    public static function rupiah(int $amount): string
    {
        return 'Rp '.number_format($amount, 0, ',', '.');
    }

    public static function person(User $user): array
    {
        return ['id' => $user->id, 'name' => $user->name, 'role' => $user->role->label()];
    }

    /** Manajer selalu paling depan, sisanya urut nama. Akun nonaktif tidak ikut, tetapi kembali bila diaktifkan lagi. */
    public static function team(Project $project): Collection
    {
        return $project->members->reject(fn (User $m) => $m->disabled_at && $m->id !== $project->manager_id)->sortBy(fn (User $m) => $m->id !== $project->manager_id)->values()->map(fn (User $m) => [
            'id' => $m->id,
            'name' => $m->name,
            'role' => $m->id === $project->manager_id ? 'Project Manager' : ($m->pivot->duty ?? 'Member tim'),
            'duty' => $m->pivot->duty,
        ]);
    }

    /** Berkas yang diunggah dibuka lewat aplikasi, supaya hak aksesnya tetap diperiksa. */
    public static function documentUrl(Document $document): string
    {
        return $document->path ? "/proyek/$document->project_id/dokumen/$document->id" : $document->url;
    }

    public static function document(Document $document): array
    {
        return [
            'id' => $document->id, 'name' => $document->name, 'kind' => $document->kind, 'url' => self::documentUrl($document),
            // null untuk tautan ke tempat lain.
            'mime' => $document->mime, 'size' => $document->size,
            'adder' => $document->adder->name, 'at' => $document->created_at->format('Y-m-d H:i'),
        ];
    }

    /** Butuh Project::withHealth() serta relasi unit, manager, dan members. */
    public static function project(Project $project): array
    {
        return [
            'id' => $project->id,
            'name' => $project->name,
            'color' => $project->colour(),
            'unit' => $project->unit->name,
            'sector' => $project->unit->sector,
            'manager' => $project->manager->name,
            'team' => self::team($project),
            'status' => $project->status->value,
            'condition' => $project->condition(),
            'daysLate' => $project->daysLate(),
            'problem' => $project->mainProblem()?->only('id', 'title', 'status'),
            'forecastEnd' => Forecast::of($project)['end'],
            'progress' => $project->progress(),
            'work' => $project->work(),
            'tasks' => $project->tasks_count,
            'done' => $project->done_count,
            'steps' => $project->tasks->map(fn (Task $t) => [
                'title' => $t->title,
                'phase' => $t->phase,
                'due' => $t->planned_due_date->format('Y-m-d'),
                'state' => $t->step(planned: true),
            ]),
            'blocked' => $project->blocked_count,
            // Tugas yang menurut jadwal seharusnya sudah selesai hari ini.
            'planned' => $project->planned_count,
            'start' => $project->start_date->toDateString(),
            'end' => $project->end_date->toDateString(),
            'budget' => $project->budget,
            'spent' => $project->spent,
            'overBudget' => $project->overBudget(),
        ];
    }

    /** Tugas untuk timeline: isi kartunya ditambah rentang proyeknya, batas geser jadwalnya. */
    public static function scheduled(Task $task, User $viewer): array
    {
        return self::task($task, $viewer) + ['from' => $task->project->start_date->toDateString(), 'to' => $task->project->end_date->toDateString()];
    }

    /** Pilihan tugas yang bisa ditunggu tugas lain. */
    public static function taskChoice(Task $task): array
    {
        return ['id' => $task->id, 'title' => $task->title, 'phase' => $task->phase, 'due' => $task->due_date->toDateString(), 'status' => $task->status->value];
    }

    /** Butuh relasi project, assignee, dan dependencies. */
    public static function task(Task $task, User $viewer): array
    {
        return [
            'id' => $task->id,
            'projectId' => $task->project_id,
            'project' => $task->project->name,
            'phase' => $task->phase,
            'title' => $task->title,
            'assigneeId' => $task->assignee_id,
            'assignee' => $task->assignee->name,
            'start' => $task->start_date->toDateString(),
            'due' => $task->due_date->toDateString(),
            'plannedDue' => $task->planned_due_date->toDateString(),
            'status' => $task->status->value,
            'state' => $task->step(),
            'startOverdue' => $task->startOverdue(),
            'reason' => $task->blocked_reason,
            'blockedDays' => $task->blocked_at ? (int) $task->blocked_at->startOfDay()->diffInDays(today()) : null,
            'quietDays' => $task->quietDays(),
            'returned' => $task->status === TaskStatus::Selesai ? null : $task->returned_reason,
            'dependsOn' => $task->dependencies->modelKeys(),
            'waitingFor' => $task->waitingFor(),
            'hours' => $task->hours,
            'priority' => $task->priority ?? 'normal',
            // null bila tidak dimuat, lihat Task::cardCounts().
            'items' => $task->items_count,
            'itemsDone' => $task->items_done,
            'notes' => $task->notes_count,
            'canSchedule' => $task->status !== TaskStatus::Selesai && $viewer->can('manage', $task->project),
            'canUpdate' => $viewer->can('updateStatus', $task),
            'checked' => (bool) $task->checked_at,
            // Policy-nya menolak yang belum selesai. Disaring di sini karena pemeriksaan hak mahal bila diulang ribuan kali.
            'canCheck' => $task->status === TaskStatus::Selesai && $viewer->can('check', $task),
            'canSendBack' => $task->status === TaskStatus::Selesai && $viewer->can('sendBack', $task),
        ];
    }

    /** Acara yang belum lewat dalam lima hari ke depan, untuk Overview dan Dashboard. */
    public static function agenda(User $viewer): Collection
    {
        return CalendarEvent::visibleTo($viewer)->where('ends_at', '>=', now())->where('starts_at', '<', today()->addDays(5))
            ->with(['project', 'creator', 'attendees'])->orderBy('starts_at')->get()
            ->map(fn (CalendarEvent $e) => self::event($e, $viewer));
    }

    public static function event(CalendarEvent $event, User $viewer): array
    {
        return [
            'id' => $event->id,
            'type' => $event->type,
            'title' => $event->title,
            'start' => $event->starts_at->format('Y-m-d H:i'),
            'end' => $event->ends_at->format('Y-m-d H:i'),
            'past' => $event->ends_at->isPast(),
            'location' => $event->location,
            // Undangan tidak membuka nama proyek yang tidak boleh dilihat.
            'project' => $event->project && $viewer->can('view', $event->project) ? $event->project->only('id', 'name') : null,
            'creator' => $event->creator->name,
            'hasMinutes' => (bool) $event->minutes_at,
            'attendees' => $event->attendees->pluck('name'),
            'attendeeIds' => $event->attendees->modelKeys(),
            'canUpdate' => $viewer->can('update', $event),
            'canDelete' => $viewer->can('delete', $event),
        ];
    }

    public static function log(ProjectLog $log): array
    {
        return [
            'id' => $log->id, 'kind' => $log->kind, 'text' => $log->text, 'detail' => $log->detail,
            'user' => $log->user->name, 'at' => $log->created_at->format('Y-m-d H:i'),
        ];
    }

    public static function expense(Expense $expense): array
    {
        return [
            'id' => $expense->id, 'category' => $expense->category, 'amount' => $expense->amount, 'date' => $expense->spent_on->toDateString(),
            'note' => $expense->note, 'user' => $expense->user->name,
        ];
    }

    public static function risk(Risk $risk): array
    {
        return [
            'id' => $risk->id, 'title' => $risk->title, 'likelihood' => $risk->likelihood, 'impact' => $risk->impact, 'level' => $risk->level(),
            'mitigation' => $risk->mitigation, 'status' => $risk->status, 'ownerId' => $risk->owner_id, 'owner' => $risk->owner->name,
        ];
    }

    /** Delapan kejadian terbaru di tugas-tugas ini. Perubahan beruntun yang sama cukup ditulis sekali. */
    public static function activity(array $taskIds): Collection
    {
        return TaskLog::whereIn('task_id', $taskIds)->with(['user', 'task.project'])->latest()->latest('id')->limit(60)->get()
            ->unique(fn (TaskLog $l) => "$l->user_id|$l->task_id|$l->type|{$l->status?->value}")->take(8)->values()->map(fn (TaskLog $l) => [
                'id' => $l->id, 'user' => $l->user->name, 'type' => $l->type, 'status' => $l->status?->value,
                'taskId' => $l->task_id, 'task' => $l->task->title, 'project' => $l->task->project->name,
                'ago' => $l->created_at->locale('id')->diffForHumans(),
            ]);
    }

    /** Butuh Project::withProgress() pada relasi project. */
    public static function approval(Approval $approval, User $viewer): array
    {
        return [
            'id' => $approval->id,
            'type' => $approval->type->value,
            'status' => $approval->status->value,
            'projectId' => $approval->project_id,
            'project' => $approval->project->name,
            'unit' => $approval->project->unit->name,
            'sector' => $approval->project->unit->sector,
            'start' => $approval->project->start_date->toDateString(),
            'end' => $approval->project->end_date->toDateString(),
            'budget' => $approval->project->budget,
            'spent' => $approval->project->spent,
            'tasks' => $approval->project->tasks_count,
            'done' => $approval->project->done_count,
            'progress' => $approval->project->progress(),
            'initialEnd' => $approval->project->initial_end_date->toDateString(),
            // Kelengkapan serah terima, untuk yang memutuskan.
            'closing' => $approval->status === ApprovalStatus::Menunggu && $approval->isHandover() ? $approval->project->closing() : null,
            // Tim dan berkas terbaru proyek baru, untuk yang memutuskan.
            'proposal' => $approval->status === ApprovalStatus::Menunggu && $approval->type === ApprovalType::ProyekBaru ? [
                'people' => $approval->project->members()->count(),
                'documents' => $approval->project->documents()->with('adder')->latest('id')->get()->unique(fn (Document $d) => "$d->kind|$d->name")->values()->map(self::document(...)),
            ] : null,
            'newEnd' => $approval->new_end_date?->toDateString(),
            'old' => $approval->old_value,
            'new' => $approval->new_value,
            'reason' => $approval->reason,
            'requester' => $approval->requester->name,
            'requestedAt' => $approval->created_at->format('Y-m-d H:i'),
            'decider' => $approval->decider?->name,
            'decidedAt' => $approval->decided_at?->format('Y-m-d H:i'),
            'note' => $approval->note,
            'canDecide' => $approval->status === ApprovalStatus::Menunggu && $viewer->can('decide', $approval),
            'canWithdraw' => $approval->status === ApprovalStatus::Menunggu && $viewer->can('withdraw', $approval),
        ];
    }
}
