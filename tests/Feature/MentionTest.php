<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Mail\NoticeDigest;
use App\Models\Notice;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use Illuminate\Support\Facades\Mail;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** Menyebut orang dengan @nama di catatan tugas. */
class MentionTest extends TestCase
{
    private Project $project;

    private Task $task;

    private User $head;

    private User $rizky;

    protected function setUp(): void
    {
        parent::setUp();
        $this->project = $this->project();
        $this->task = $this->task($this->project);
        $this->head = $this->named(Role::KepalaIct, 'Anwar Sadikin');
        $this->rizky = $this->named(Role::Anggota, 'Rizky');
        $this->project->members()->attach($this->rizky);
    }

    private function named(Role $role, string $name): User
    {
        return tap($this->user($role))->update(['name' => $name]);
    }

    private function write(string $body): void
    {
        Notice::query()->delete();
        $this->actingAs($this->task->assignee)->post($this->task->url().'/catatan', ['body' => $body])->assertSessionHasNoErrors();
    }

    private function titles(User $user): array
    {
        return Notice::where('user_id', $user->id)->where('title', 'not like', 'Beri kabar%')->pluck('title')->all();
    }

    public function test_a_mentioned_person_gets_one_notice_and_an_email(): void
    {
        Mail::fake();
        $this->write("Mohon dicek @anwar sadikin, dan @{$this->project->manager->name}.");
        $title = "{$this->task->assignee->name} menyebut Anda di Survei lokasi";
        $this->assertSame([$title], $this->titles($this->head));
        $this->assertSame([$title], $this->titles($this->project->manager), 'tidak ditambah kabar catatan baru');
        $this->assertSame([], $this->titles($this->rizky));

        $this->travel(11)->minutes();
        $this->artisan('notifikasi:email');
        Mail::assertSent(NoticeDigest::class, fn (NoticeDigest $m) => $m->hasTo($this->head->email) && $m->hasSubject($title));
    }

    public function test_the_longest_name_wins_and_other_text_is_no_mention(): void
    {
        $aditya = $this->named(Role::Anggota, 'Rizky Aditya');
        $this->project->members()->attach($aditya);
        $this->write('@Rizky Aditya tolong');
        $this->assertSame([[], 1], [$this->titles($this->rizky), count($this->titles($aditya))]);
        $this->write('@Rizky dan @Rizky Aditya');
        $this->assertSame([1, 1], [count($this->titles($this->rizky)), count($this->titles($aditya))]);
        $this->write('kirim ke surat@Rizky, @Rizkya, atau Rizky');
        $this->assertSame([], $this->titles($this->rizky));
    }

    public function test_only_people_who_can_see_the_project_are_mentioned(): void
    {
        $outsider = $this->named(Role::Anggota, 'Orang Luar');
        $client = $this->named(Role::Pengguna, 'Wakil Unit');
        $gone = tap($this->named(Role::KepalaIct, 'Sudah Keluar'), fn (User $u) => $u->forceFill(['disabled_at' => now()])->save());
        $self = $this->task->assignee;
        $this->write("@Orang Luar @Wakil Unit @Sudah Keluar @$self->name");
        foreach ([$outsider, $client, $gone, $self] as $user) {
            $this->assertSame([], $this->titles($user), $user->name);
        }

        $this->get($this->task->url())->assertInertia(fn (Page $p) => $p->where('mentionable', fn ($people) => collect($people)->pluck('id')->sort()->values()->all()
            === collect([$this->project->manager_id, $self->id, $this->head->id, $this->rizky->id])->sort()->values()->all()));
    }
}
