<?php

namespace App\Http\Controllers;

use App\Models\Task;
use App\Models\TaskItem;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/** Checklist tugas, diisi manajer proyek atau penanggung jawabnya. */
class TaskItemController extends Controller
{
    private const MAX = 30;

    public function store(Request $request, Task $task): RedirectResponse
    {
        Gate::authorize('editItems', $task);
        $data = $request->validate(['text' => 'required|string|max:255'], attributes: ['text' => 'langkah']);
        if ($task->items()->count() >= self::MAX) {
            throw ValidationException::withMessages(['text' => 'Paling banyak '.self::MAX.' langkah. Pecah menjadi tugas lain bila perlu.']);
        }
        $task->items()->create($data);

        return back();
    }

    public function update(Request $request, Task $task, TaskItem $item): RedirectResponse
    {
        Gate::authorize('editItems', $task);
        $item->update($request->validate(['done' => 'required|boolean']));

        return back();
    }

    public function destroy(Task $task, TaskItem $item): RedirectResponse
    {
        Gate::authorize('editItems', $task);
        $item->delete();

        return back();
    }
}
