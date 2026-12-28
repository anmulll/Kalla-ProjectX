<?php

namespace Tests;

use App\Enums\ApprovalStatus;
use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Approval;
use App\Models\Project;
use App\Models\Task;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\Storage;

abstract class TestCase extends BaseTestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        Storage::fake();
        $this->travelTo('2026-12-23 09:00:00'); // Rabu
    }

    protected function unit(string $name = 'Bumi Karsa'): Unit
    {
        return Unit::firstOrCreate(['name' => $name], ['sector' => 'Konstruksi']);
    }

    /** Orang ICT tidak punya unit. Pengguna selalu mewakili satu unit. */
    protected function user(Role $role, ?Unit $unit = null): User
    {
        return User::factory()->create(['role' => $role, 'unit_id' => $role->needsUnit() ? ($unit ?? $this->unit())->id : null]);
    }

    protected function project(array $attributes = []): Project
    {
        $project = Project::create($attributes + [
            'name' => 'Gudang',
            'unit_id' => $this->unit()->id,
            'manager_id' => $attributes['manager_id'] ?? $this->user(Role::Manajer)->id,
            'status' => ProjectStatus::Berjalan,
            'start_date' => '2026-12-01',
            'end_date' => '2027-01-31',
            'budget' => 1_000_000,
            'spent' => 0,
        ]);
        $project->members()->attach($project->manager_id);

        return $project;
    }

    protected function task(Project $project, array $attributes = []): Task
    {
        $assignee = $attributes['assignee_id'] ?? $this->user(Role::Anggota)->id;
        $project->members()->syncWithoutDetaching([$assignee]);

        return $project->tasks()->create($attributes + [
            'assignee_id' => $assignee,
            'phase' => 'Persiapan',
            'title' => 'Survei lokasi',
            'start_date' => '2026-12-10',
            'due_date' => '2027-01-10',
            'status' => TaskStatus::Berjalan,
        ]);
    }

    protected function approval(Project $project, ApprovalType $type, ?string $new = null): Approval
    {
        return $project->approvals()->create([
            'requested_by' => $project->manager_id,
            'type' => $type,
            'old_value' => null,
            'new_value' => $new,
            'reason' => 'Hujan',
            'status' => ApprovalStatus::Menunggu,
        ]);
    }

    protected function fresh(Project $project): Project
    {
        return Project::withHealth()->findOrFail($project->id);
    }
}
