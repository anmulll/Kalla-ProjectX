<?php

namespace Tests\Feature;

use App\Enums\ApprovalType;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Notice;
use App\Models\Project;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

/** Kabar yang sampai ke orang yang bisa membantu: pengingat, eskalasi, dan pemberitahuan ke Kepala Unit serta Direksi. */
class EscalationTest extends TestCase
{
    private Project $project;

    private User $manager;

    private User $head;

    private User $direksi;

    protected function setUp(): void
    {
        parent::setUp();
        $this->project = $this->project();
        $this->manager = $this->project->manager;
        $this->head = $this->user(Role::KepalaUnit, $this->project->unit);
        $this->direksi = $this->user(Role::Direksi);
    }

    /** Judul yang belum dibaca setelah orangnya membuka aplikasi. */
    private function visit(User $user): array
    {
        Cache::flush();
        $this->actingAs($user)->get('/notifikasi')->assertOk();

        return Notice::where('user_id', $user->id)->whereNull('read_at')->orderBy('id')->pluck('title')->all();
    }

    public function test_waiting_requests_are_reminded_every_three_days(): void
    {
        $approval = $this->approval($this->project, ApprovalType::Anggaran, '1500000');
        $this->travel(2)->days();
        $this->assertSame([], $this->visit($this->head));
        $this->travel(1)->days();
        $this->assertSame(['Perubahan anggaran sudah menunggu 3 hari'], $this->visit($this->head));
        $this->assertSame(['Perubahan anggaran sudah menunggu 3 hari'], $this->visit($this->head), 'tidak berulang di hari yang sama');
        $this->assertSame([], $this->visit($this->direksi), 'belum sampai di Direksi');
        $this->travel(4)->days();
        $this->assertSame(['Perubahan anggaran sudah menunggu 6 hari'], $this->visit($this->head), 'menggantikan pengingat lama');

        // Hitungan dimulai lagi di tahap berikutnya, dan pengingat Kepala Unit tidak perlu dibaca lagi.
        $this->post("/persetujuan/$approval->id", ['approve' => true])->assertSessionHasNoErrors();
        $this->assertSame([], $this->visit($this->head));
        $this->travel(3)->days();
        $this->assertSame(['Perubahan anggaran menunggu keputusan Anda', 'Perubahan anggaran sudah menunggu 3 hari'], $this->visit($this->direksi));
    }

    public function test_long_blocked_tasks_reach_the_unit_head_then_direksi(): void
    {
        $task = $this->task($this->project, ['title' => 'Rangka']);
        $block = fn () => $this->actingAs($task->assignee)->patch($task->url().'/status', ['status' => 'terhambat', 'blocked_reason' => 'Baja belum datang'])->assertSessionHasNoErrors();
        $block();
        $this->travel(2)->days();
        $this->assertSame([], $this->visit($this->head));
        $this->travel(1)->days();
        $this->assertSame(['Terhambat 3 hari: Rangka'], $this->visit($this->head));
        $this->assertSame([], $this->visit($this->direksi));
        $this->assertSame([], $this->visit($this->user(Role::KepalaUnit, $this->unit('Unit lain'))));

        // Memperbaiki alasannya tidak memulai hitungan dari awal.
        $this->actingAs($task->assignee)->patch($task->url().'/status', ['status' => 'terhambat', 'blocked_reason' => 'Baja tertahan di pelabuhan']);
        $this->travel(4)->days();
        $this->assertSame(['Terhambat 7 hari: Rangka'], $this->visit($this->direksi));
        $this->assertSame(['Terhambat 3 hari: Rangka'], $this->visit($this->head));

        $this->actingAs($task->assignee)->patch($task->url().'/status', ['status' => 'berjalan']);
        $this->assertSame([], $this->visit($this->head));
        $this->assertSame([], $this->visit($this->direksi));
        $this->assertNull($task->fresh()->blocked_at);

        // Terhambat lagi dihitung dari awal dan dikabarkan lagi.
        $block();
        $this->travel(3)->days();
        $this->assertSame(['Terhambat 3 hari: Rangka'], $this->visit($this->head));
    }

    public function test_spending_near_and_over_budget_is_announced(): void
    {
        $spend = fn (int $amount) => $this->actingAs($this->manager)->post("/proyek/{$this->project->id}/pengeluaran", [
            'category' => 'Material', 'amount' => $amount, 'spent_on' => '2026-12-20', 'note' => 'Semen',
        ])->assertSessionHasNoErrors();
        $name = $this->project->name;

        $spend(890_000);
        $this->assertSame([], $this->visit($this->head));
        $spend(20_000);
        $this->assertSame(["Anggaran terpakai 91%: $name"], $this->visit($this->head));
        $this->assertSame([], $this->visit($this->direksi));
        $spend(90_000);
        $this->assertCount(1, $this->visit($this->head), 'tepat 100% belum melebihi');
        $spend(1);
        $this->assertContains("Melebihi anggaran: $name", $this->visit($this->head));
        $this->assertSame(["Melebihi anggaran: $name"], $this->visit($this->direksi));
        $spend(1);
        $this->assertCount(1, $this->visit($this->direksi), 'sekali saja');
        $this->assertSame([], $this->visit($this->manager), 'pencatatnya sendiri tidak dikabari');
    }

    public function test_the_unit_head_follows_status_changes_and_final_decisions(): void
    {
        $this->actingAs($this->manager)->post("/proyek/{$this->project->id}/pengajuan", ['type' => 'status', 'new_value' => 'ditunda', 'reason' => 'Lahan dipakai'])->assertSessionHasNoErrors();
        $this->assertSame(["Perubahan status diajukan: {$this->project->name}"], $this->visit($this->head));
        $this->actingAs($this->direksi)->post('/persetujuan/'.$this->project->approvals()->sole()->id, ['approve' => true])->assertSessionHasNoErrors();
        $this->assertContains('Perubahan status disetujui', $this->visit($this->head));
    }

    public function test_the_assignee_hears_about_status_changes_by_the_manager(): void
    {
        $task = $this->task($this->project, ['title' => 'Rangka']);
        $change = fn (array $data) => $this->actingAs($this->manager)->patch($task->url().'/status', $data)->assertSessionHasNoErrors();
        $change(['status' => 'terhambat', 'blocked_reason' => 'Baja']);
        $this->assertSame(['Status tugas Anda diubah: Rangka'], $this->visit($task->assignee));
        // Diurungkan sebelum sempat dibaca, jadi tidak ada yang perlu dikabarkan.
        $change(['status' => 'berjalan', 'undo' => true]);
        $this->assertSame([], $this->visit($task->assignee));
        $change(['status' => 'selesai']);
        $this->assertSame(['Status tugas Anda diubah: Rangka'], $this->visit($task->assignee));
        $this->assertSame(TaskStatus::Selesai, $task->fresh()->status);

        $own = $this->task($this->project, ['title' => 'Pondasi', 'assignee_id' => $task->assignee_id]);
        $this->actingAs($task->assignee)->patch($own->url().'/status', ['status' => 'selesai']);
        $this->assertCount(1, $this->visit($task->assignee));
    }
}
