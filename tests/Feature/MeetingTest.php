<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\CalendarEvent;
use App\Models\Notice;
use App\Models\Project;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

class MeetingTest extends TestCase
{
    private function meeting(Project $project, array $data = [], array $attendees = []): CalendarEvent
    {
        $meeting = CalendarEvent::create($data + [
            'project_id' => $project->id, 'created_by' => $project->manager_id, 'type' => 'meeting', 'title' => 'Rapat mingguan',
            'starts_at' => '2026-12-22 09:00', 'ends_at' => '2026-12-22 10:00',
        ]);
        $meeting->attendees()->attach(array_map(fn (User $u) => $u->id, $attendees));

        return $meeting;
    }

    public function test_a_decision_becomes_a_task_with_an_owner(): void
    {
        $project = $this->project();
        $member = $this->user(Role::Anggota);
        $guest = $this->user(Role::Anggota);
        $project->members()->attach($member);
        $meeting = $this->meeting($project, attendees: [$project->manager, $member, $guest]);
        $url = "/proyek/$project->id/meeting/$meeting->id";

        $this->actingAs($project->manager)->patch("$url/notulen", ['minutes' => 'Material terlambat.', 'decisions' => ['Pesan baja baru', '  Tambah   regu ']])->assertSessionHasNoErrors();
        $this->get($url)->assertInertia(fn (Page $page) => $page->component('meeting')
            ->where('meeting.minutes', 'Material terlambat.')->where('meeting.decisions', ['Pesan baja baru', 'Tambah regu'])
            ->where('meeting.canDelete', false)->has('tasks', 0));

        $this->post("/proyek/$project->id/tugas", [
            'phase' => 'Konstruksi', 'title' => 'Pesan baja baru', 'assignee_id' => $member->id, 'start_date' => '2026-12-23', 'due_date' => '2026-12-30',
            'event_id' => $meeting->id, 'decision' => 'Pesan baja baru',
        ])->assertSessionHasNoErrors();
        $task = $meeting->tasks()->sole();
        $this->get($url)->assertInertia(fn (Page $page) => $page->where('tasks.0.decision', 'Pesan baja baru')->where('tasks.0.assignee', $member->name));
        $this->get($task->url())->assertInertia(fn (Page $page) => $page->where('task.meeting', ['id' => $meeting->id, 'title' => 'Rapat mingguan']));

        // Peserta tim menuju halaman meeting, tamu yang tidak bisa membuka proyek menuju Kalender.
        $this->assertSame($url, Notice::where('user_id', $member->id)->where('kind', 'meeting')->sole()->url);
        $this->assertSame('/kalender?bulan=2026-12', Notice::where('user_id', $guest->id)->sole()->url);

        // Perbaikan notulen dicatat, tetapi tidak memberi tahu peserta lagi.
        $this->patch("$url/notulen", ['minutes' => 'Material terlambat dua minggu.', 'decisions' => ['Pesan baja baru'], 'revision' => $this->revision($url)]);
        $this->assertSame(1, Notice::where('user_id', $guest->id)->count());
        $this->assertContains('memperbarui notulen Rapat mingguan', $project->logs()->pluck('text')->all());
    }

    public function test_who_writes_minutes_and_when(): void
    {
        $unit = $this->unit();
        $project = $this->project(['unit_id' => $unit->id, 'manager_id' => $this->user(Role::Manajer, $unit)->id]);
        $member = $this->user(Role::Anggota);
        $project->members()->attach($member);
        $form = ['minutes' => 'Isi', 'decisions' => []];
        $meeting = $this->meeting($project);
        $url = "/proyek/$project->id/meeting/$meeting->id";

        foreach ([$member, $this->user(Role::Direksi), $this->user(Role::Pemantau)] as $reader) {
            $this->actingAs($reader)->get($url)->assertInertia(fn (Page $page) => $page->where('canWrite', false)->where('canManage', false));
            $this->patch("$url/notulen", $form)->assertForbidden();
        }
        $this->actingAs($this->user(Role::Anggota))->get($url)->assertForbidden();
        $this->actingAs($this->user(Role::KepalaUnit, $unit))->patch("$url/notulen", $form)->assertSessionHasNoErrors();

        $this->actingAs($project->manager);
        $this->patch("$url/notulen", ['minutes' => ''])->assertSessionHasErrors('minutes');
        $this->patch("$url/notulen", ['decisions' => [str_repeat('a', 256)]] + $form)->assertSessionHasErrors('decisions.0');
        $later = $this->meeting($project, ['starts_at' => '2026-12-24 09:00', 'ends_at' => '2026-12-24 10:00']);
        $this->patch("/proyek/$project->id/meeting/$later->id/notulen", $form)->assertSessionHasErrors('minutes');

        $other = $this->project();
        $this->get("/proyek/$project->id/meeting/".$this->meeting($other)->id)->assertNotFound();
        $this->get("/proyek/$project->id/meeting/".$this->meeting($project, ['type' => 'event'])->id)->assertNotFound();
    }

    public function test_a_task_cannot_claim_a_meeting_from_another_project(): void
    {
        $project = $this->project();
        $meeting = $this->meeting($this->project(), ['minutes_at' => now()]);
        $this->actingAs($project->manager)->post("/proyek/$project->id/tugas", [
            'phase' => 'A', 'title' => 'B', 'assignee_id' => $project->manager_id, 'start_date' => '2026-12-23', 'due_date' => '2026-12-30', 'event_id' => $meeting->id,
        ])->assertSessionHasErrors('event_id');
    }

    public function test_attendees_hear_about_invitations_moves_and_cancellations(): void
    {
        $project = $this->project();
        [$a, $b] = [$this->user(Role::Anggota), $this->user(Role::Anggota)];
        $form = ['title' => 'Rapat', 'starts_at' => '2026-12-28T09:00', 'ends_at' => '2026-12-28T10:00', 'location' => 'Daring'];
        $this->actingAs($project->manager)->post('/kalender', ['type' => 'meeting', 'project_id' => $project->id, 'attendees' => [$a->id]] + $form)->assertSessionHasNoErrors();
        $event = CalendarEvent::sole();
        $this->patch("/kalender/$event->id", ['title' => 'Rapat besar', 'attendees' => [$a->id]] + $form);
        $this->patch("/kalender/$event->id", ['starts_at' => '2026-12-28T08:00', 'attendees' => [$a->id, $b->id]] + $form);
        $this->from("/proyek/$project->id/meeting/$event->id")->delete("/kalender/$event->id")->assertRedirect("/proyek/$project->id/meeting");

        $titles = fn (User $u) => Notice::where('user_id', $u->id)->orderBy('id')->pluck('title')->all();
        $this->assertSame(['Undangan meeting: Rapat', 'Jadwal meeting berubah: Rapat', 'Meeting dibatalkan: Rapat'], $titles($a));
        $this->assertSame(['Undangan meeting: Rapat', 'Meeting dibatalkan: Rapat'], $titles($b));
        $this->assertSame(['menjadwalkan meeting Rapat', 'mengubah jadwal meeting Rapat', 'membatalkan meeting Rapat'], $project->logs()->orderBy('id')->pluck('text')->all());
    }

    public function test_a_meeting_with_minutes_stays(): void
    {
        $project = $this->project();
        $meeting = $this->meeting($project, ['minutes' => 'Isi', 'minutes_at' => now(), 'minutes_by' => $project->manager_id]);
        $this->actingAs($project->manager)->delete("/kalender/$meeting->id")->assertForbidden();
    }

    public function test_minutes_written_at_the_same_time_do_not_replace_each_other(): void
    {
        $project = $this->project();
        $meeting = $this->meeting($project);
        $url = "/proyek/$project->id/meeting/$meeting->id";
        $head = $this->user(Role::KepalaUnit, $project->unit);
        $this->actingAs($project->manager)->patch("$url/notulen", ['minutes' => 'Tulisan manajer', 'revision' => null])->assertSessionHasNoErrors();

        // Kepala Unit membuka formulirnya sebelum manajer menyimpan.
        $this->actingAs($head)->patch("$url/notulen", ['minutes' => 'Tulisan kepala unit', 'revision' => null])->assertSessionHasErrors('minutes');
        $this->assertSame('Tulisan manajer', $meeting->fresh()->minutes);

        $this->patch("$url/notulen", ['minutes' => 'Tulisan bersama', 'revision' => $this->revision($url)])->assertSessionHasNoErrors();
        $this->assertSame('Tulisan bersama', $meeting->fresh()->minutes);
    }

    /** Tanda isi notulen yang dikirim balik oleh formulirnya. */
    private function revision(string $url): ?string
    {
        return $this->get($url)->viewData('page')['props']['meeting']['revision'];
    }
}
