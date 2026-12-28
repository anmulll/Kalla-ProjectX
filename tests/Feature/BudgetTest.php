<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\Project;
use App\Support\Curve;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

class BudgetTest extends TestCase
{
    private function expense(int $amount, array $more = []): array
    {
        return $more + ['category' => 'Material', 'amount' => $amount, 'spent_on' => '2026-12-20', 'note' => 'Semen'];
    }

    public function test_expenses_add_up_to_the_realisation(): void
    {
        $project = $this->project(['budget' => 1000]);
        $url = "/proyek/$project->id";
        $this->actingAs($project->manager);

        $this->post("$url/pengeluaran", $this->expense(600))->assertSessionHasNoErrors();
        $this->post("$url/pengeluaran", $this->expense(500, ['category' => 'Peralatan']))->assertSessionHasNoErrors();
        $this->assertSame(1100, $project->fresh()->spent);
        $this->assertTrue($project->fresh()->overBudget());

        $first = $project->expenses()->oldest('id')->first();
        $this->patch("$url/pengeluaran/$first->id", $this->expense(300))->assertSessionHasNoErrors();
        $this->assertSame(800, $project->fresh()->spent);
        // Menyimpan tanpa perubahan tidak menambah riwayat.
        $this->patch("$url/pengeluaran/$first->id", $this->expense(300));
        $this->delete("$url/pengeluaran/$first->id");
        $this->assertSame(500, $project->fresh()->spent);
        $this->assertSame(['mencatat pengeluaran', 'mencatat pengeluaran', 'mengubah pengeluaran', 'menghapus pengeluaran'], $project->logs()->orderBy('id')->pluck('text')->all());

        $this->get("$url/anggaran")->assertInertia(fn (Page $page) => $page->has('budget.expenses', 1)->where('budget.used', ['Peralatan' => 500])->where('expenseCount', 1));
        // Ringkasan proyek hanya menampilkan tiga terakhir, halaman lain tidak menerimanya.
        foreach ([1, 2, 3] as $amount) {
            $this->post("$url/pengeluaran", $this->expense($amount));
        }
        $this->get($url)->assertInertia(fn (Page $page) => $page->has('budget.expenses', 3)->where('budget.expenses.0.amount', 3)->where('expenseCount', 4));
        $this->get("$url/tugas")->assertInertia(fn (Page $page) => $page->has('budget.expenses', 0));
    }

    public function test_expenses_are_checked(): void
    {
        $project = $this->project();
        $url = "/proyek/$project->id/pengeluaran";
        $this->actingAs($project->manager);
        $this->post($url, $this->expense(0))->assertSessionHasErrors('amount');
        $this->post($url, $this->expense(1, ['spent_on' => '2026-12-24']))->assertSessionHasErrors('spent_on');
        $this->post($url, $this->expense(1, ['category' => 'Rahasia']))->assertSessionHasErrors('category');
        $this->post($url, $this->expense(1, ['note' => '']))->assertSessionHasErrors('note');

        // Pengeluaran proyek lain tidak bisa diubah lewat alamat proyek ini.
        $other = $this->project()->expenses()->create($this->expense(5) + ['user_id' => $project->manager_id]);
        $this->patch("$url/$other->id", $this->expense(9))->assertNotFound();
        $this->assertSame(0, $project->fresh()->spent);
    }

    public function test_the_plan_stays_within_the_budget(): void
    {
        $project = $this->project(['budget' => 1000]);
        $this->actingAs($project->manager);
        $save = fn (array $amounts) => $this->put("/proyek/$project->id/anggaran", ['amounts' => $amounts]);

        $save(['Material' => 700, 'Peralatan' => 301])->assertSessionHasErrors('amounts');
        $this->assertSame(0, $project->budgetItems()->count());
        $save(['Material' => 700, 'Tenaga kerja' => 300])->assertSessionHasNoErrors();
        $save(['Material' => 600, 'Tenaga kerja' => null])->assertSessionHasNoErrors();
        $this->assertSame(['Material' => 600], $project->budgetItems()->pluck('amount', 'category')->all());
        $save(['Rahasia' => 1])->assertSessionHasErrors('amounts');
    }

    public function test_the_curve_ends_at_todays_numbers(): void
    {
        $project = $this->project(['budget' => 1000, 'start_date' => '2026-12-01', 'end_date' => '2027-01-31']);
        $early = $this->task($project, ['start_date' => '2026-12-01', 'due_date' => '2026-12-10', 'status' => TaskStatus::Selesai]);
        $this->travelTo('2026-12-14 10:00:00');
        $early->log($project->manager, 'status', null, TaskStatus::Selesai);
        $this->travelTo('2026-12-23 09:00:00');
        // Sama-sama sepuluh hari, jadi bobotnya sama.
        $this->task($project, ['start_date' => '2026-12-11', 'due_date' => '2026-12-20']);
        $this->task($project, ['start_date' => '2027-01-01', 'due_date' => '2027-01-10']);
        $this->actingAs($project->manager)->post("/proyek/$project->id/pengeluaran", $this->expense(250));

        $curve = null;
        $this->get("/proyek/$project->id")->assertInertia(function (Page $page) use (&$curve) {
            $curve = collect($page->toArray()['props']['curve'])->keyBy('date');
        });
        $this->assertSame(['date' => '2026-12-01', 'plan' => 0, 'done' => 0, 'spent' => 0], $curve['2026-12-01']);
        // Selesai empat hari setelah tenggatnya.
        $this->assertSame([33, 33], [$curve['2026-12-15']['plan'], $curve['2026-12-15']['done']]);
        $this->assertSame(['date' => '2026-12-23', 'plan' => 66, 'done' => 33, 'spent' => 25], $curve['2026-12-23']);
        $this->assertSame(['date' => '2027-01-31', 'plan' => 100, 'done' => null, 'spent' => null], $curve['2027-01-31']);
        $this->assertSame(['done' => $curve['2026-12-23']['done'], 'plan' => $curve['2026-12-23']['plan']], $this->fresh($project)->work());
    }

    public function test_a_long_project_keeps_a_readable_number_of_points(): void
    {
        $project = $this->project(['start_date' => '2020-01-01', 'end_date' => '2030-01-01']);
        $this->task($project);
        $this->actingAs($project->manager)->get("/proyek/$project->id")->assertInertia(fn (Page $page) => $page->where('curve', fn ($c) => count($c) <= 33 && count($c) > 25));
        $this->assertSame([], Curve::of(Project::withHealth()->find($this->project()->id)));
    }

    public function test_a_new_budget_cannot_be_smaller_than_the_plan(): void
    {
        $project = $this->project();
        $this->actingAs($project->manager)->put("/proyek/$project->id/anggaran", ['amounts' => ['Material' => 900_000]])->assertSessionHasNoErrors();
        $ask = fn (int $budget) => $this->post("/proyek/$project->id/pengajuan", ['type' => 'anggaran', 'new_value' => $budget, 'reason' => 'Hemat']);
        $ask(899_999)->assertSessionHasErrors(['new_value' => 'Anggaran baru tidak boleh di bawah rinciannya, Rp 900.000. Kurangi rinciannya lebih dulu.']);
        $ask(900_000)->assertSessionHasNoErrors();

        // Rinciannya bisa bertambah selama pengajuan menunggu.
        $this->put("/proyek/$project->id/anggaran", ['amounts' => ['Material' => 950_000]])->assertSessionHasNoErrors();
        $this->actingAs($this->user(Role::KepalaIct, $project->unit))->post('/persetujuan/'.$project->approvals()->sole()->id, ['approve' => true])->assertSessionHasErrors('approval');
        $this->assertSame(1_000_000, $project->fresh()->budget);
    }
}
