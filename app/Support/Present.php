<?php

namespace App\Support;

use App\Enums\ApprovalStatus;
use App\Enums\TaskStatus;
use App\Models\Approval;
use App\Models\CalendarEvent;
use App\Models\Document;
use App\Models\Expense;
use App\Models\Project;
use App\Models\ProjectLog;
use App\Models\ProjectTemplate;
use App\Models\Risk;
use App\Models\Task;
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
            'role' => $m->id === $project->manager_id ? 'Manajer proyek' : ($m->pivot->duty ?? 'Anggota tim'),
            'duty' => $m->pivot->duty,
        ]);
    }

    /** Template yang bisa dipakai pengguna ini, milik unitnya lebih dulu. */
    public static function templates(User $user): Collection
    {
        return ProjectTemplate::visibleTo($user)->with(['unit', 'creator'])->orderByRaw('unit_id IS NULL')->orderBy('name')->get()->map(function (ProjectTemplate $t) use ($user) {
            $tasks = collect($t->content['tasks']);

            return [
                'id' => $t->id, 'name' => $t->name, 'description' => $t->description, 'unit' => $t->unit?->name, 'creator' => $t->creator?->name,
                'days' => $t->content['days'], 'tasks' => $tasks->count(),
                'phases' => $tasks->groupBy('phase')->map(fn (Collection $list, string $name) => [
                    'name' => $name, 'tasks' => $list->pluck('title'), 'start' => $list->min('start'), 'end' => $list->max('end'),
                ])->values(),
                'costs' => collect($t->content['costs'])->sortDesc()->map(fn ($percent, string $category) => ['category' => $category, 'percent' => $percent])->values(),
                'risks' => array_column($t->content['risks'], 'title'),
                'canDelete' => $t->canDelete($user),
            ];
        });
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
            'unit' => $project->unit->name,
            'sector' => $project->unit->sector,
            'manager' => $project->manager->name,
            'team' => self::team($project),
            'status' => $project->status->value,
            'condition' => $project->condition(),
            'daysLate' => $project->daysLate(),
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
            'reason' => $task->blocked_reason,
            'blockedDays' => $task->blocked_at ? (int) $task->blocked_at->startOfDay()->diffInDays(today()) : null,
            'quietDays' => $task->quietDays(),
            'returned' => $task->status === TaskStatus::Selesai ? null : $task->returned_reason,
            'dependsOn' => $task->dependencies->modelKeys(),
            'waitingFor' => $task->waitingFor(),
            'canUpdate' => $viewer->can('updateStatus', $task),
            'checked' => (bool) $task->checked_at,
            'canCheck' => $viewer->can('check', $task),
            'canSendBack' => $viewer->can('sendBack', $task),
        ];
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
            // Isi rencana, untuk yang memutuskan proyek mulai berjalan.
            'plan' => $approval->status === ApprovalStatus::Menunggu && $approval->isPlan() ? [
                'budget' => (int) $approval->project->budgetItems()->sum('amount'), 'risks' => $approval->project->risks()->count(), 'people' => $approval->project->members()->count(),
            ] : null,
            'newEnd' => $approval->new_end_date?->toDateString(),
            'old' => $approval->old_value,
            'new' => $approval->new_value,
            'reason' => $approval->reason,
            'requester' => $approval->requester->name,
            'requestedAt' => $approval->created_at->format('Y-m-d H:i'),
            // null bila sudah diputuskan.
            'forwards' => $approval->status === ApprovalStatus::Menunggu && $approval->forwards(),
            'waitingFor' => $approval->status === ApprovalStatus::Menunggu ? $approval->decidingRole()->label() : null,
            'endorser' => $approval->endorser?->name,
            'endorsedAt' => $approval->endorsed_at?->format('Y-m-d H:i'),
            'decider' => $approval->decider?->name,
            'decidedAt' => $approval->decided_at?->format('Y-m-d H:i'),
            'note' => $approval->note,
            'canDecide' => $approval->status === ApprovalStatus::Menunggu && $viewer->can('decide', $approval),
            'canWithdraw' => $approval->status === ApprovalStatus::Menunggu && $viewer->can('withdraw', $approval),
        ];
    }
}
