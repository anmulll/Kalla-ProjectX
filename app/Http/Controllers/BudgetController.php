<?php

namespace App\Http\Controllers;

use App\Models\Expense;
use App\Models\Project;
use App\Support\Present;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/** Rencana per kategori dan pengeluaran proyek. */
class BudgetController extends Controller
{
    public function plan(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('manage', $project);
        $data = $request->validate([
            'amounts' => 'required|array:'.implode(',', Expense::CATEGORIES),
            'amounts.*' => 'nullable|integer|min:0|max:1000000000000000',
        ]);
        $amounts = array_filter(array_map(intval(...), $data['amounts']));

        $project->changeExpenses($request->user(), function (Project $project) use ($amounts, $request) {
            $total = array_sum($amounts);
            if ($total > $project->budget) {
                throw ValidationException::withMessages(['amounts' => 'Jumlah breakdown '.Present::rupiah($total).' melebihi budget '.Present::rupiah($project->budget).'. Kurangi breakdown-nya, atau request perubahan budget.']);
            }
            $project->budgetItems()->whereNotIn('category', array_keys($amounts))->delete();
            foreach ($amounts as $category => $amount) {
                $project->budgetItems()->updateOrCreate(['category' => $category], ['amount' => $amount]);
            }
            $project->log($request->user(), 'anggaran', 'mengatur breakdown budget', Present::rupiah($total).' dari '.Present::rupiah($project->budget).' sudah di-breakdown');
        });

        return back()->with('message', 'Breakdown budget disimpan.');
    }

    public function store(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('run', $project);
        $data = $request->validate(Expense::rules(), Expense::MESSAGES);
        $project->changeExpenses($request->user(), function (Project $project) use ($data, $request) {
            $expense = $project->expenses()->create($data + ['user_id' => $request->user()->id]);
            $project->log($request->user(), 'anggaran', 'mencatat expense', $expense->summary());
        });

        return back()->with('message', 'Expense dicatat.');
    }

    public function update(Request $request, Project $project, Expense $expense): RedirectResponse
    {
        Gate::authorize('run', $project);
        $data = $request->validate(Expense::rules(), Expense::MESSAGES);
        $project->changeExpenses($request->user(), function (Project $project) use ($data, $expense, $request) {
            $old = $expense->summary();
            $expense->update($data);
            if ($expense->wasChanged()) {
                $project->log($request->user(), 'anggaran', 'meng-edit expense', "Semula $old\nMenjadi {$expense->summary()}");
            }
        });

        return back()->with('message', 'Expense diperbarui.');
    }

    public function destroy(Request $request, Project $project, Expense $expense): RedirectResponse
    {
        Gate::authorize('run', $project);
        $project->changeExpenses($request->user(), function (Project $project) use ($expense, $request) {
            $expense->delete();
            $project->log($request->user(), 'anggaran', 'menghapus expense', $expense->summary());
        });

        return back()->with('message', 'Expense dihapus.');
    }
}
