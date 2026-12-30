<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\CalendarEvent;
use App\Models\User;
use Tests\TestCase;

class SearchTest extends TestCase
{
    /** @return array<string, list<string>>|null bagian => judul yang ditemukan */
    private function find(User $user, string $q): ?array
    {
        $groups = $this->actingAs($user)->get('/cari?q='.rawurlencode($q))->assertOk()->inertiaProps('groups');

        return $groups === null ? null : collect($groups)->mapWithKeys(fn (array $g) => [$g['id'] => array_column($g['items'], 'title')])->filter()->all();
    }

    public function test_results_stay_inside_the_viewers_projects(): void
    {
        $mine = $this->project(['name' => 'Gudang granit']);
        $task = $this->task($mine, ['title' => 'Pesan granit']);
        $other = $this->project(['name' => 'Lobi granit', 'unit_id' => $this->unit('Kalla Toyota')->id]);
        $hidden = $this->task($other, ['title' => 'Pasang granit']);
        foreach ([$mine, $other] as $project) {
            $project->documents()->create(['added_by' => $project->manager_id, 'name' => "Kontrak $project->name", 'kind' => 'Kontrak', 'url' => 'https://example.com']);
        }

        $this->assertSame(['proyek' => ['Gudang granit'], 'tugas' => ['Pesan granit'], 'dokumen' => ['Kontrak Gudang granit']], $this->find($mine->manager, 'granit'));
        $this->assertSame([], $this->find($mine->manager, $hidden->assignee->name));
        $this->assertSame([$task->assignee->name], $this->find($mine->manager, $task->assignee->name)['orang']);
        $this->assertCount(2, $this->find($this->user(Role::KepalaIct), 'granit')['proyek']);

        // Orang yang ikut dua proyek hanya menampilkan proyek yang boleh dilihat pencarinya.
        $other->members()->attach($task->assignee_id);
        $people = collect($this->actingAs($mine->manager)->get('/cari?q='.rawurlencode($task->assignee->name))->inertiaProps('groups'))->firstWhere('id', 'orang');
        $this->assertSame(['Gudang granit'], array_column($people['items'][0]['projects'], 'name'));
    }

    public function test_every_word_must_match_and_wildcards_are_plain_text(): void
    {
        $project = $this->project(['name' => 'Gudang utama', 'description' => 'Diskon 50% untuk besi']);
        $this->assertSame(['Gudang utama'], $this->find($project->manager, 'besi GUDANG')['proyek']);
        $this->assertSame([], $this->find($project->manager, 'gudang bandara'));
        $this->assertSame(['Gudang utama'], $this->find($project->manager, '50%')['proyek']);
        $this->assertSame([], $this->find($project->manager, 'g%utama'));
        $this->assertSame([], $this->find($project->manager, '__'));
        $this->assertNull($this->find($project->manager, 'g'));
        $this->get('/cari?q[]=gudang')->assertOk();
        $this->get('/cari')->assertOk();
    }

    public function test_meeting_minutes_are_searched_only_for_those_who_may_read_them(): void
    {
        $project = $this->project();
        $guest = $this->user(Role::Anggota);
        $meeting = CalendarEvent::create(['project_id' => $project->id, 'created_by' => $project->manager_id, 'type' => 'meeting', 'title' => 'Rapat vendor',
            'starts_at' => '2026-12-22 10:00', 'ends_at' => '2026-12-22 11:00', 'minutes' => 'Kontrak dibatalkan', 'decisions' => 'Cari pengganti', 'minutes_at' => now()]);
        $meeting->attendees()->attach($guest);
        $found = fn (User $user, string $q) => $this->actingAs($user)->getJson('/cari?q='.urlencode($q))->json('groups.3.total');

        foreach (['dibatalkan', 'pengganti', 'vendor dibatalkan'] as $secret) {
            $this->assertSame(0, $found($guest, $secret), $secret);
            $this->assertSame(1, $found($project->manager, $secret), $secret);
        }
        // Judulnya tetap bisa dicari oleh yang diundang.
        $this->assertSame(1, $found($guest, 'vendor'));
    }
}
