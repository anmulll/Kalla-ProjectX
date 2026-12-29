<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Notice;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** Kabar, pengembalian, dan pengurungan tugas. */
class TaskFlowTest extends TestCase
{
    private Project $project;

    private Task $task;

    private User $manager;

    private User $member;

    private string $url;

    protected function setUp(): void
    {
        parent::setUp();
        $this->project = $this->project();
        $this->task = $this->task($this->project);
        [$this->manager, $this->member] = [$this->project->manager, $this->task->assignee];
        $this->url = $this->task->url();
    }

    private function titles(User $user): array
    {
        return Notice::where('user_id', $user->id)->orderBy('id')->pluck('title')->all();
    }

    private function move(User $by, string $status, array $more = [], ?Task $task = null)
    {
        return $this->actingAs($by)->patch(($task ?? $this->task)->url().'/status', ['status' => $status] + $more)->assertSessionHasNoErrors();
    }

    private function form(Task $task, array $changes = []): array
    {
        return $changes + [
            'phase' => $task->phase, 'title' => $task->title, 'assignee_id' => $task->assignee_id,
            'start_date' => $task->start_date->toDateString(), 'due_date' => $task->due_date->toDateString(),
        ];
    }

    public function test_the_board_lists_recently_finished_work(): void
    {
        $this->move($this->member, 'selesai');
        $stranger = $this->user(Role::Pengguna, $this->unit('Unit Lain'));
        $done = fn (User $by, int $count) => $this->actingAs($by)->get('/tugas')->assertInertia(fn (Page $p) => $p->has('done', $count));

        $done($this->manager, 1);
        $done($this->member, 1);
        $done($stranger, 0);

        // Seminggu kemudian hanya yang masih harus diperiksa manajer.
        $this->travel(8)->days();
        $done($this->member, 0);
        $done($this->manager, 1);
    }

    public function test_the_manager_hears_about_finished_work(): void
    {
        $this->move($this->member, 'selesai');
        $notice = Notice::where('user_id', $this->manager->id)->sole();
        $this->assertSame('Tugas selesai: Survei lokasi', $notice->title);
        $this->assertStringContainsString('belum ada bukti', $notice->body);
        $this->assertSame($this->url, $notice->url);

        // Dibuka lagi sebelum sempat dibaca: kabarnya ditarik.
        $this->move($this->member, 'berjalan');
        $this->assertSame([], $this->titles($this->manager));

        // Sudah dibaca: manajer perlu tahu bahwa keadaannya berubah.
        $this->task->files()->create(['user_id' => $this->member->id, 'name' => 'a.jpg', 'path' => 'a', 'mime' => 'image/jpeg', 'size' => 1]);
        $this->move($this->member, 'selesai');
        $this->assertStringContainsString('1 bukti', Notice::where('user_id', $this->manager->id)->sole()->body);
        Notice::query()->update(['read_at' => now()]);
        $this->move($this->member, 'berjalan');
        $this->assertSame(['Tugas selesai: Survei lokasi', 'Tugas dibuka lagi: Survei lokasi'], $this->titles($this->manager));
    }

    public function test_a_status_change_can_be_undone(): void
    {
        $this->task->update(['status' => TaskStatus::Terhambat, 'blocked_reason' => 'Izin', 'returned_reason' => 'Foto kurang']);
        $undo = $this->move($this->member, 'selesai')->baseResponse->getSession()->get('undo');
        $this->assertSame("$this->url/status", $undo['url']);

        $this->patch($undo['url'], $undo['data'])->assertSessionHasNoErrors()->assertSessionMissing('undo');
        $task = $this->task->fresh();
        $this->assertSame([TaskStatus::Terhambat, 'Izin', 'Foto kurang'], [$task->status, $task->blocked_reason, $task->returned_reason]);
        $this->assertSame(['Tugas terhambat: Survei lokasi'], $this->titles($this->manager));
    }

    public function test_an_undo_that_would_be_refused_is_not_offered(): void
    {
        $first = $this->task($this->project, ['title' => 'Izin']);
        $this->task->dependencies()->attach($first);
        $this->move($this->member, 'terhambat', ['blocked_reason' => 'Izin'])->assertSessionMissing('undo');
    }

    public function test_the_manager_can_send_finished_work_back(): void
    {
        $back = "$this->url/kembalikan";
        $reason = ['reason' => 'Foto bentang 3 belum ada'];
        $this->actingAs($this->manager)->post($back, $reason)->assertForbidden(); // belum selesai

        $this->move($this->member, 'selesai');
        foreach ([$this->member, $this->user(Role::KepalaIct), $this->user(Role::KepalaIct, $this->project->unit)] as $other) {
            $this->actingAs($other)->post($back, $reason)->assertForbidden();
        }
        $this->actingAs($this->manager)->post($back)->assertSessionHasErrors('reason');
        $this->get($this->url)->assertInertia(fn (Page $page) => $page->where('task.canSendBack', true)->where('task.returned', null));
        $this->post($back, $reason)->assertSessionHasNoErrors();

        $this->assertSame(TaskStatus::Berjalan, $this->task->fresh()->status);
        $notice = Notice::where('user_id', $this->member->id)->where('title', 'not like', 'Beri kabar%')->sole();
        $this->assertSame(['Tugas dikembalikan: Survei lokasi', $reason['reason']], [$notice->title, $notice->body]);
        $this->assertSame(['kembali', $reason['reason']], [$this->task->logs()->latest('id')->first()->type, $this->task->logs()->latest('id')->first()->body]);
        $this->assertSame('mengembalikan tugas Survei lokasi', $this->project->logs()->latest('id')->first()->text);
        $this->actingAs($this->member)->get($this->url)->assertInertia(fn (Page $page) => $page->where('task.returned', $reason['reason'])->where('task.canSendBack', false));

        // Alasan lama tidak muncul lagi setelah diselesaikan, juga bila nanti dibuka sendiri.
        $this->move($this->member, 'selesai');
        $this->get($this->url)->assertInertia(fn (Page $page) => $page->where('task.returned', null));
        $this->move($this->member, 'berjalan');
        $this->assertNull($this->task->fresh()->returned_reason);
    }

    public function test_a_manager_just_reopens_their_own_task(): void
    {
        $own = $this->task($this->project, ['assignee_id' => $this->manager->id, 'status' => TaskStatus::Selesai]);
        $this->actingAs($this->manager)->post($own->url().'/kembalikan', ['reason' => 'x'])->assertForbidden();
        $this->move($this->manager, 'berjalan', [], $own);
    }

    public function test_a_finished_project_does_not_take_work_back(): void
    {
        $this->task->update(['status' => TaskStatus::Selesai]);
        $this->project->update(['status' => 'selesai']);
        $this->actingAs($this->manager)->post("$this->url/kembalikan", ['reason' => 'x'])->assertForbidden();
    }

    public function test_changes_by_the_manager_reach_the_people_involved(): void
    {
        $this->actingAs($this->manager)->put($this->url, $this->form($this->task, ['title' => 'Survei tanah']))->assertSessionHasNoErrors();
        $this->assertSame([], $this->titles($this->member)); // judul saja tidak mengubah pekerjaannya

        $this->put($this->url, $this->form($this->task->fresh(), ['due_date' => '2027-01-20']))->assertSessionHasNoErrors();
        $notice = Notice::where('user_id', $this->member->id)->sole();
        $this->assertSame('Tugas diubah: Survei tanah', $notice->title);
        $this->assertStringContainsString('20 Jan 2027', $notice->body);

        $next = $this->user(Role::Anggota, $this->project->unit);
        $this->project->members()->attach($next);
        $this->put($this->url, $this->form($this->task->fresh(), ['assignee_id' => $next->id]))->assertSessionHasNoErrors();
        $this->assertSame(['Tugas baru: Survei tanah'], $this->titles($next));
        $moved = Notice::where('user_id', $this->member->id)->whereNull('read_at')->sole();
        $this->assertSame('Tugas dialihkan: Survei tanah', $moved->title);
        $this->assertStringContainsString($next->name, $moved->body);

        $this->delete($this->url);
        $removed = Notice::where('user_id', $next->id)->sole();
        $this->assertSame(['Tugas dihapus: Survei tanah', "/tugas/proyek/{$this->project->id}"], [$removed->title, $removed->url]);
    }

    public function test_everyone_in_the_conversation_hears_a_reply(): void
    {
        [$head, $gone] = [$this->user(Role::KepalaIct), $this->user(Role::Anggota, $this->project->unit)];
        $this->project->members()->attach($gone);
        $this->actingAs($head)->post("$this->url/catatan", ['body' => 'Kapan selesai?']);
        $this->actingAs($gone)->post("$this->url/catatan", ['body' => 'Saya bantu']);
        $this->project->members()->detach($gone);
        Notice::query()->delete();

        $this->actingAs($this->member)->post("$this->url/catatan", ['body' => 'Jumat'])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertSame(['Catatan baru di Survei lokasi'], $this->titles($head));
        $this->assertSame(['Catatan baru di Survei lokasi'], $this->titles($this->manager));
        $this->assertSame([], $this->titles($gone)); // tidak lagi boleh melihat proyeknya
    }

    public function test_the_manager_hears_about_late_and_unblocked_work(): void
    {
        $late = $this->task($this->project, ['title' => 'Pondasi', 'due_date' => '2026-12-20']);
        $this->actingAs($this->manager)->get('/notifikasi');
        $this->travel(2)->minutes();
        $this->get('/notifikasi');
        $notice = Notice::where('user_id', $this->manager->id)->sole();
        $this->assertSame('Tugas tim lewat tenggat: Pondasi', $notice->title);
        $this->assertStringContainsString($late->assignee->name, $notice->body);
        $this->move($late->assignee, 'selesai', [], $late);
        $this->assertNotNull($notice->fresh()->read_at);

        Notice::query()->delete();
        $this->move($this->member, 'terhambat', ['blocked_reason' => 'Izin']);
        $this->move($this->member, 'berjalan');
        // Kabar terhambat yang belum dibaca sudah tidak berlaku.
        $this->assertSame(['Tidak lagi terhambat: Survei lokasi'], $this->titles($this->manager));
    }

    public function test_reopening_tells_those_who_were_waiting(): void
    {
        [$ready, $done, $held] = array_map(fn ($title) => $this->task($this->project, ['title' => $title, 'status' => TaskStatus::Belum]), ['Rangka', 'Atap', 'Cat']);
        $other = $this->task($this->project, ['title' => 'Izin']);
        collect([$ready, $done, $held])->each(fn (Task $t) => $t->dependencies()->attach($this->task));
        $held->dependencies()->attach($other);

        $this->move($this->member, 'selesai');
        $this->assertSame(['Tugas bisa dimulai: Rangka'], $this->titles($ready->assignee));
        $done->update(['status' => TaskStatus::Selesai]);

        $this->actingAs($this->manager)->post("$this->url/kembalikan", ['reason' => 'Ukur ulang'])->assertSessionHasNoErrors();
        $this->assertSame([], $this->titles($ready->assignee)); // belum sempat dibaca, jadi cukup ditarik
        $this->assertContains('Periksa lagi: Atap', $this->titles($done->assignee));
        $this->assertSame([], $this->titles($held->assignee)); // sejak awal belum bisa dimulai

        $this->move($this->member, 'selesai');
        Notice::query()->update(['read_at' => now()]);
        $this->move($this->member, 'berjalan');
        $this->assertContains('Menunggu lagi: Rangka', $this->titles($ready->assignee));
    }

    public function test_the_page_shows_what_was_just_finished(): void
    {
        $old = $this->task($this->project, ['assignee_id' => $this->member->id, 'title' => 'Lama']);
        $this->travelTo('2026-12-10 09:00:00');
        $this->move($this->member, 'selesai', [], $old);
        $this->travelTo('2026-12-23 09:00:00');
        $this->move($this->member, 'selesai');

        $this->get('/tugas')->assertInertia(fn (Page $page) => $page->has('people', 0)->has('finished', 1)
            ->where('finished.0.title', 'Survei lokasi')->where('finished.0.at', '2026-12-23')->where('finished.0.canUpdate', true));
        $this->actingAs($this->manager)->get('/tugas')->assertInertia(fn (Page $page) => $page->has('finished', 0));
    }

    public function test_the_form_knows_when_other_tasks_end(): void
    {
        $other = $this->task($this->project, ['title' => 'Izin', 'due_date' => '2027-01-05']);
        $this->actingAs($this->manager)->get($this->url)->assertInertia(fn (Page $page) => $page
            ->where('others.0.id', $other->id)->where('others.0.due', '2027-01-05')->where('others.0.status', 'berjalan'));
    }
}
