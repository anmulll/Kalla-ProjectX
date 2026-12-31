<?php

namespace Tests\Feature;

use App\Enums\ApprovalStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Approval;
use App\Models\CalendarEvent;
use Tests\TestCase;

class HomeTest extends TestCase
{
    public function test_second_screen_data_follows_the_role(): void
    {
        $head = $this->user(Role::KepalaIct);
        $project = $this->project();
        $other = $this->project(['name' => 'Milik lain', 'unit_id' => $this->unit('Kalla Aspal')->id]);
        // Bobot keduanya sama (10 hari): satu selesai sebelum jadwalnya, satu lewat dan belum selesai.
        $this->task($project, ['status' => TaskStatus::Selesai, 'start_date' => '2026-12-24', 'due_date' => '2027-01-02']);
        $late = $this->task($project, ['start_date' => '2026-12-10', 'due_date' => '2026-12-19']);
        $late->log($head, 'status', null, TaskStatus::Berjalan);

        $this->travelTo('2026-12-20 09:00');
        foreach ([$project, $other] as $p) {
            Approval::create(['project_id' => $p->id, 'requested_by' => $p->manager_id, 'type' => 'anggaran', 'reason' => 'x', 'status' => ApprovalStatus::Menunggu]);
        }
        $this->travelTo('2026-12-23 09:00');
        foreach (['Dekat' => '2026-12-25', 'Jauh' => '2027-01-05'] as $title => $day) {
            CalendarEvent::create(['created_by' => $head->id, 'type' => 'event', 'title' => $title, 'starts_at' => "$day 09:00", 'ends_at' => "$day 10:00"]);
        }

        $home = fn ($user) => $this->actingAs($user)->get('/')->assertOk()->viewData('page')['props'];

        $props = $home($head);
        $this->assertSame([['Gudang', 'Perubahan budget', 3], ['Milik lain', 'Perubahan budget', 3]], collect($props['waiting'])->map(fn ($r) => [$r['project'], $r['type'], $r['days']])->sortBy(0)->values()->all());
        $this->assertSame(['Dekat'], collect($props['events'])->pluck('title')->all());
        $this->assertCount(7, $props['busy']);
        $this->assertSame(['2026-12-23', 1], array_values(collect($props['busy'])->last()));
        // Proyek tanpa task tidak punya kurva.
        $this->assertSame(['Semua project', 'Gudang'], collect($props['curves'])->pluck('name')->all());
        $today = collect($props['curves'][1]['points'])->firstWhere('date', '2026-12-23');
        // Anggaran tidak ikut ke Dashboard.
        $this->assertSame([50, 50, null], [$today['plan'], $today['done'], $today['spent']]);

        // Manajer: hanya proyek yang boleh dilihatnya.
        $this->assertSame(['Gudang'], collect($home($project->manager)['waiting'])->pluck('project')->all());

        // Anggota dan wakil unit tidak punya urusan approval.
        $this->assertArrayNotHasKey('waiting', $home($late->assignee));
        $outsider = $home($this->user(Role::Pengguna));
        $this->assertArrayNotHasKey('waiting', $outsider);
        $this->assertSame([], collect($outsider['events'])->all());
    }
}
