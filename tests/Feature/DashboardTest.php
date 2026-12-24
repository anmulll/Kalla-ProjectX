<?php

namespace Tests\Feature;

use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\CalendarEvent;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** Hari ini Rabu, 23 Desember 2026. */
class DashboardTest extends TestCase
{
    private function open(User $user, callable $check): void
    {
        $this->actingAs($user)->get('/')->assertOk()->assertInertia($check);
    }

    public function test_plan_counts_tasks_due_until_today(): void
    {
        $project = $this->project();
        $this->task($project, ['due_date' => '2026-12-22', 'status' => TaskStatus::Selesai]);
        $this->task($project, ['due_date' => '2026-12-23']);
        $this->task($project, ['due_date' => '2026-12-24']);

        $this->open($this->user(Role::Direksi), fn (Page $page) => $page
            ->where('projects.0.planned', 2)->where('projects.0.done', 1)->where('projects.0.tasks', 3));
    }

    public function test_tasks_cover_ten_weeks_and_every_problem_outside_them(): void
    {
        $project = $this->project(['start_date' => '2026-10-01', 'end_date' => '2027-06-30']);
        foreach ([
            ['Selesai lama', '2026-11-29', TaskStatus::Selesai],
            ['Terlambat lama', '2026-11-02', TaskStatus::Berjalan],
            ['Hari pertama', '2026-11-30', TaskStatus::Selesai],
            ['Hari terakhir', '2027-02-07', TaskStatus::Belum],
            ['Sesudahnya', '2027-02-08', TaskStatus::Belum],
            ['Terhambat jauh', '2027-05-01', TaskStatus::Terhambat],
        ] as [$title, $due, $status]) {
            $this->task($project, ['title' => $title, 'start_date' => '2026-10-05', 'due_date' => $due, 'status' => $status]);
        }

        $this->open($this->user(Role::Direksi), fn (Page $page) => $page
            ->where('weeks.0', '2026-11-30')->where('weeks.3', '2026-12-21')->where('weeks.9', '2027-02-01')->has('weeks', 10)
            ->where('tasks', fn ($tasks) => $tasks->pluck('title')->all() === ['Terlambat lama', 'Hari pertama', 'Hari terakhir', 'Terhambat jauh']));
    }

    public function test_workload_counts_hidden_projects_without_naming_them(): void
    {
        $ours = $this->project();
        $task = $this->task($ours);
        $this->task($ours, ['assignee_id' => $task->assignee_id, 'start_date' => '2026-12-28']); // baru mulai minggu depan
        $hidden = $this->project(['unit_id' => $this->unit('Kalla Aspal')->id, 'name' => 'Proyek Lain']);
        $this->task($hidden, ['assignee_id' => $task->assignee_id, 'title' => 'Rahasia']);
        $this->task($hidden);

        $this->open($this->user(Role::KepalaUnit, $ours->unit), fn (Page $page) => $page
            ->has('people', 1)->where('people.0.id', $task->assignee_id)->where('people.0.active', 2)->where('people.0.projectIds', [$ours->id])
            ->where('tasks', fn ($tasks) => $tasks->every(fn ($t) => $t['projectId'] === $ours->id)));
    }

    public function test_agenda_shows_unfinished_events_of_the_next_five_days(): void
    {
        $direksi = $this->user(Role::Direksi);
        foreach ([
            ['Sudah lewat', '2026-12-23 08:00', '2026-12-23 08:30'],
            ['Sedang berlangsung', '2026-12-23 08:30', '2026-12-23 09:30'],
            ['Hari kelima', '2026-12-27 23:00', '2026-12-27 23:30'],
            ['Hari keenam', '2026-12-28 00:00', '2026-12-28 01:00'],
        ] as [$title, $start, $end]) {
            CalendarEvent::create(['created_by' => $direksi->id, 'type' => 'meeting', 'title' => $title, 'starts_at' => $start, 'ends_at' => $end]);
        }

        $this->open($direksi, fn (Page $page) => $page
            ->where('events', fn ($events) => $events->pluck('title')->all() === ['Sedang berlangsung', 'Hari kelima']));
    }

    public function test_waiting_marks_what_the_viewer_decides(): void
    {
        $change = $this->project();
        $this->approval($change, ApprovalType::Anggaran, '5');
        $this->approval($change, ApprovalType::Anggaran, '1500000')->decide($this->user(Role::KepalaUnit, $change->unit), true, null);
        $this->approval($this->project(['status' => ProjectStatus::Diajukan, 'budget' => 7]), ApprovalType::ProyekBaru);
        $this->approval($change, ApprovalType::Status, 'ditunda');

        $decides = fn (User $user) => function (Page $page) use ($user) {
            $page->has('waiting', 4)->where('waiting', fn ($waiting) => $waiting->where('canDecide', true)->pluck('type')->all() === match ($user->role) {
                Role::Direksi => ['anggaran', 'status'],
                Role::KepalaUnit => ['anggaran', 'proyek_baru'],
                default => [],
            })->where('user.toDecide', match ($user->role) {
                Role::Direksi, Role::KepalaUnit => 2,
                default => 0,
            });
        };
        foreach ([$this->user(Role::Direksi), $this->user(Role::KepalaUnit, $change->unit), $this->user(Role::Pemantau)] as $user) {
            $this->open($user, $decides($user));
        }
    }
}
