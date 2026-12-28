<?php

namespace Tests\Feature;

use App\Enums\Role;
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
}
