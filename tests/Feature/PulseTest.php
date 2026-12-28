<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\User;
use Tests\TestCase;

/** Layar bertanya tiap 15 detik apakah ada yang berubah, dan hanya memuat ulang bila tandanya berbeda. */
class PulseTest extends TestCase
{
    private function pulse(User $user): string
    {
        return $this->actingAs($user)->getJson('/denyut')->assertOk()->json('pulse');
    }

    public function test_the_mark_only_moves_when_something_changed(): void
    {
        $project = $this->project();
        $task = $this->task($project);
        $direksi = $this->user(Role::Direksi);
        $url = "/proyek/$project->id/tugas/$task->id/status";

        $before = $this->pulse($direksi);
        $this->assertSame($before, $this->get('/')->viewData('page')['props']['pulse']);
        $this->assertSame($before, $this->pulse($direksi));

        // Isian yang ditolak tidak mengubah apa pun.
        $this->actingAs($project->manager)->patch($url, ['status' => 'terhambat'])->assertSessionHasErrors();
        $this->assertSame($before, $this->pulse($direksi));

        $this->actingAs($project->manager)->patch($url, ['status' => TaskStatus::Selesai->value])->assertSessionHasNoErrors();
        $after = $this->pulse($direksi);
        $this->assertNotSame($before, $after);

        $this->travelTo('2026-12-24 00:00:05');
        $this->assertNotSame($after, $this->pulse($direksi));
    }

    public function test_reading_notices_only_concerns_the_reader(): void
    {
        $project = $this->project();
        $task = $this->task($project, ['due_date' => '2026-12-20']);
        [$reader, $other] = [$task->assignee, $this->user(Role::Direksi)];
        [$mine, $theirs] = [$this->pulse($reader), $this->pulse($other)];

        $this->actingAs($reader)->post('/notifikasi/dibaca')->assertRedirect();
        $this->assertNotSame($mine, $this->pulse($reader));
        $this->assertSame($theirs, $this->pulse($other));
    }

    public function test_an_expired_session_is_told_so(): void
    {
        $this->getJson('/denyut')->assertUnauthorized();
    }
}
