<?php

namespace Tests\Feature;

use App\Enums\ApprovalType;
use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Notice;
use App\Models\Project;
use App\Models\ProjectLog;
use App\Models\User;
use App\Support\History;
use Illuminate\Support\Facades\Cache;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

class HistoryTest extends TestCase
{
    private function titles(User $user): array
    {
        return Notice::where('user_id', $user->id)->orderBy('id')->pluck('title')->all();
    }

    private function texts(Project $project): array
    {
        return $project->logs()->orderBy('id')->pluck('text')->all();
    }

    public function test_a_budget_request_is_followed_from_start_to_decision(): void
    {
        $unit = $this->unit();
        $head = $this->user(Role::KepalaUnit, $unit);
        $board = $this->user(Role::Direksi);
        $project = $this->project(['unit_id' => $unit->id, 'manager_id' => $this->user(Role::Manajer, $unit)->id, 'budget' => 1_000_000]);
        $manager = $project->manager;

        $this->actingAs($manager)->post("/proyek/$project->id/pengajuan", ['type' => 'anggaran', 'new_value' => 2_000_000, 'reason' => 'Harga naik'])->assertSessionHasNoErrors();
        $this->assertSame(['Perubahan anggaran menunggu keputusan Anda'], $this->titles($head));
        $this->assertSame([], $this->titles($board));
        $this->assertSame([], $this->titles($manager));

        $approval = $project->approvals()->sole();
        $this->actingAs($head)->post("/persetujuan/$approval->id", ['approve' => true]);
        $this->assertSame(['Perubahan anggaran menunggu keputusan Anda'], $this->titles($board));
        // Tahap Kepala Unit sudah lewat, jadi pemberitahuannya tidak lagi terhitung baru.
        $this->assertSame(0, Notice::where('user_id', $head->id)->whereNull('read_at')->count());

        $this->actingAs($board)->post("/persetujuan/$approval->id", ['approve' => false, 'note' => 'Terlalu besar']);
        $this->assertSame(['Perubahan anggaran disetujui Kepala Unit, menunggu Direksi', 'Perubahan anggaran ditolak'], $this->titles($manager));
        $this->assertSame(['mengajukan perubahan anggaran', 'menyetujui perubahan anggaran dan meneruskannya ke Direksi', 'menolak perubahan anggaran'], $this->texts($project));
        $this->assertSame("Rp 1.000.000 menjadi Rp 2.000.000\nCatatan: Terlalu besar", $project->logs()->latest('id')->value('detail'));
    }

    public function test_every_change_of_the_manager_is_recorded(): void
    {
        $project = $this->project();
        $manager = $project->manager;
        $member = $this->user(Role::Anggota);
        $this->actingAs($manager);
        $url = "/proyek/$project->id";

        $this->post("$url/pengeluaran", ['category' => 'Material', 'amount' => 250, 'spent_on' => '2026-12-22', 'note' => 'Semen']);
        $this->post("$url/tim", ['user_id' => $member->id, 'duty' => 'Teknisi']);
        $form = ['phase' => 'Konstruksi', 'title' => 'Pondasi', 'assignee_id' => $member->id, 'start_date' => '2026-12-23', 'due_date' => '2026-12-30'];
        $this->post("$url/tugas", $form)->assertSessionHasNoErrors();
        $task = $project->tasks()->sole();
        $this->put("$url/tugas/$task->id", ['due_date' => '2026-12-31', 'assignee_id' => $manager->id] + $form);
        $this->patch("$url/tugas/$task->id/status", ['status' => 'selesai']);
        $this->patch("$url/tugas/$task->id/status", ['status' => 'berjalan']);
        $this->post("$url/dokumen", ['name' => 'Kontrak', 'kind' => 'Kontrak', 'url' => 'https://example.com/a']);
        $this->delete("$url/dokumen/".$project->documents()->sole()->id);
        $this->delete("$url/tugas/$task->id");

        $this->assertSame([
            'mencatat pengeluaran', "menambahkan $member->name ke tim", 'menambahkan tugas Pondasi', 'mengubah tugas Pondasi',
            'menyelesaikan tugas Pondasi', 'membuka lagi tugas Pondasi', 'menambahkan dokumen Kontrak', 'menghapus dokumen Kontrak', 'menghapus tugas Pondasi',
        ], $this->texts($project));
        $this->assertSame("Rp 250 untuk Material, 22 Des 2026\nSemen", $project->logs()->oldest('id')->value('detail'));
        // Notifikasi tugas yang dihapus ikut hilang, supaya tidak menuju halaman yang tidak ada.
        $this->assertSame(["Anda masuk tim $project->name"], $this->titles($member));

        $this->get($url)->assertInertia(fn (Page $page) => $page->has('logs', 5)->where('logCount', 9)->where('logs.0.text', 'menghapus tugas Pondasi'));
        $this->get("$url/riwayat")->assertInertia(fn (Page $page) => $page->component('project-section')->has('logs', 9));

        $this->delete("$url/tim/$member->id");
        $this->assertSame([], $this->titles($member));
        $this->actingAs($member)->get("$url/riwayat")->assertForbidden();
    }

    public function test_new_managers_and_finished_projects_are_announced(): void
    {
        $unit = $this->unit();
        $head = $this->user(Role::KepalaUnit, $unit);
        $project = $this->project(['unit_id' => $unit->id, 'manager_id' => $this->user(Role::Manajer, $unit)->id]);
        $new = $this->user(Role::Manajer, $unit);
        $this->actingAs($head)->patch("/proyek/$project->id/manajer", ['manager_id' => $new->id])->assertSessionHasNoErrors();
        $this->assertSame(["Anda sekarang mengelola $project->name"], $this->titles($new));

        $this->task($project->fresh(), ['status' => TaskStatus::Selesai, 'checked_at' => now()]);
        $board = $this->user(Role::Direksi);
        $this->actingAs($new)->post("/proyek/$project->id/selesai", ['reason' => 'Siap dipakai'])->assertSessionHasNoErrors();
        $this->actingAs($head)->post('/persetujuan/'.$project->approvals()->sole()->id, ['approve' => true])->assertSessionHasNoErrors();
        $this->assertSame(["Proyek selesai: $project->name"], $this->titles($board));
        $this->assertContains('Serah terima proyek disetujui', $this->titles($new));
        $this->assertSame(['mengganti manajer proyek', 'mengajukan serah terima proyek', 'menyetujui serah terima proyek'], $this->texts($project));
    }

    public function test_feedback_reaches_the_manager_and_the_answer_reaches_the_author(): void
    {
        $project = $this->project();
        $board = $this->user(Role::Direksi);
        $this->actingAs($board)->post("/proyek/$project->id/feedback", ['body' => 'Apa rencananya?']);
        $this->assertSame(["Feedback baru dari $board->name"], $this->titles($project->manager));
        $this->actingAs($project->manager)->patch("/proyek/$project->id/feedback/".$project->feedback()->sole()->id, ['reply' => 'Minggu depan.']);
        $this->assertSame(['Feedback Anda sudah ditindaklanjuti'], $this->titles($board));
        $this->assertSame(['memberi feedback', "menindaklanjuti feedback $board->name"], $this->texts($project));
    }

    public function test_deadlines_are_reminded_once(): void
    {
        $project = $this->project();
        $member = $this->user(Role::Anggota);
        $project->members()->attach($member);
        $task = fn (string $title, string $due, array $more = []) => $this->task($project, ['title' => $title, 'assignee_id' => $member->id, 'start_date' => '2026-12-20', 'due_date' => $due] + $more);
        $task('Lewat', '2026-12-20');
        $near = $task('Dekat', '2026-12-25');
        $task('Jauh', '2026-12-26');
        $task('Beres', '2026-12-20', ['status' => TaskStatus::Selesai]);

        $this->actingAs($member)->get('/notifikasi')->assertInertia(fn (Page $page) => $page->has('notices', 2)->where('user.unread', 2));
        Cache::flush();
        $this->get('/notifikasi')->assertInertia(fn (Page $page) => $page->has('notices', 2));
        $this->assertEqualsCanonicalizing(['Lewat tenggat: Lewat', 'Tenggat dekat: Dekat'], $this->titles($member));

        // Tenggat yang dipindah diingatkan lagi.
        $near->update(['due_date' => '2026-12-24']);
        Cache::flush();
        $this->get('/notifikasi')->assertInertia(fn (Page $page) => $page->has('notices', 3));

        $project->update(['status' => ProjectStatus::Ditunda]);
        Notice::query()->delete();
        Cache::flush();
        $this->get('/notifikasi')->assertInertia(fn (Page $page) => $page->has('notices', 0));
    }

    public function test_notices_are_private_and_can_be_read(): void
    {
        $project = $this->project();
        $board = $this->user(Role::Direksi);
        foreach (['Satu', 'Dua'] as $body) {
            $this->actingAs($board)->post("/proyek/$project->id/feedback", ['body' => $body]);
        }
        $notice = Notice::where('user_id', $project->manager_id)->first();
        $this->get("/notifikasi/$notice->id")->assertNotFound();
        $this->post('/notifikasi/dibaca');
        $this->assertNull($notice->fresh()->read_at);

        $this->actingAs($project->manager)->get("/notifikasi/$notice->id")->assertRedirect("/proyek/$project->id/feedback");
        $this->get('/')->assertInertia(fn (Page $page) => $page->where('user.unread', 1));
        $this->post('/notifikasi/dibaca');
        $this->get('/')->assertInertia(fn (Page $page) => $page->where('user.unread', 0));
    }

    public function test_history_is_rebuilt_from_what_is_already_there(): void
    {
        $project = $this->project();
        $board = $this->user(Role::Direksi);
        $project->feedback()->create(['author_id' => $board->id, 'body' => 'Apa rencananya?']);
        $this->approval($project, ApprovalType::Jadwal, $project->end_date->addDays(5)->toDateString());
        $this->task($project)->log($project->manager, 'status', 'Material belum datang', TaskStatus::Terhambat);

        History::rebuild();
        History::rebuild();
        $this->assertEqualsCanonicalizing(['mengajukan perubahan jadwal', 'memberi feedback', 'menandai tugas '.$project->tasks()->sole()->title.' terhambat'], $this->texts($project));
        $this->assertSame(3, ProjectLog::count());
    }
}
