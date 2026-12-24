<?php

namespace App\Http\Controllers;

use App\Models\Project;
use App\Models\Task;
use App\Models\TaskFile;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

class TaskFileController extends Controller
{
    public function store(Request $request, Project $project, Task $task): RedirectResponse
    {
        Gate::authorize('updateStatus', $task);
        $data = $request->validate([
            'files' => 'required|array|max:5',
            // Isi dan nama berkas sama-sama diperiksa, supaya berkas lain tidak bisa menyamar.
            'files.*' => 'file|max:10240|mimes:'.TaskFile::TYPES.'|extensions:'.TaskFile::TYPES,
            'note' => 'nullable|string|max:255',
        ]);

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

        return back()->with('message', count($data['files']) > 1 ? count($data['files']).' bukti diunggah.' : 'Bukti diunggah.');
    }

    public function show(Project $project, Task $task, TaskFile $file): StreamedResponse
    {
        Gate::authorize('view', $project);
        abort_unless(Storage::exists($file->path), 404);
        // Hanya gambar dan PDF yang dibuka di browser, sisanya diunduh.
        $inline = str_starts_with($file->mime, 'image/') || $file->mime === 'application/pdf';

        return Storage::response($file->path, $file->name, [
            'Content-Type' => $file->mime,
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, max-age=3600',
        ], $inline ? 'inline' : 'attachment');
    }

    public function destroy(Request $request, Project $project, Task $task, TaskFile $file): RedirectResponse
    {
        Gate::authorize('delete', $file);
        DB::transaction(function () use ($request, $task, $file) {
            $file->delete();
            $task->log($request->user(), 'hapus', $file->name);
        });
        Storage::delete($file->path);

        return back()->with('message', 'Bukti dihapus.');
    }
}
