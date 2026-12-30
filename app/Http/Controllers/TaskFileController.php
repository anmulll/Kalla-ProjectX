<?php

namespace App\Http\Controllers;

use App\Models\Task;
use App\Models\TaskFile;
use App\Support\Files;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

class TaskFileController extends Controller
{
    public function store(Request $request, Task $task): RedirectResponse
    {
        Gate::authorize('updateStatus', $task);
        $data = $request->validate([
            'files' => 'required|array|max:5',
            'files.*' => Files::rule(10),
            'note' => 'nullable|string|max:255',
        ]);

        if ($task->files()->count() + count($data['files']) > TaskFile::MAX_PER_TASK) {
            throw ValidationException::withMessages(['files' => 'Satu task maksimal '.TaskFile::MAX_PER_TASK.' evidence. Hapus yang tidak dipakai dulu.']);
        }

        DB::transaction(function () use ($data, $request, $task) {
            foreach ($data['files'] as $file) {
                $name = Str::limit($file->getClientOriginalName(), 240);
                $task->files()->create([
                    'user_id' => $request->user()->id,
                    'name' => $name,
                    'path' => $file->store($task->fileFolder()),
                    'mime' => $file->getMimeType(),
                    'size' => $file->getSize(),
                    'note' => $data['note'] ?? null,
                ]);
                $task->log($request->user(), 'bukti', $name);
            }
        });

        return back()->with('message', count($data['files']) > 1 ? count($data['files']).' evidence di-upload.' : 'Evidence di-upload.');
    }

    public function show(Task $task, TaskFile $file): StreamedResponse
    {
        $project = $task->project;
        Gate::authorize('view', $project);

        return Files::open($file->path, $file->name, $file->mime);
    }

    public function destroy(Request $request, Task $task, TaskFile $file): RedirectResponse
    {
        Gate::authorize('delete', $file);
        DB::transaction(function () use ($request, $task, $file) {
            $file->delete();
            $task->log($request->user(), 'hapus', $file->name);
        });
        Storage::delete($file->path);

        return back()->with('message', 'Evidence dihapus.');
    }
}
