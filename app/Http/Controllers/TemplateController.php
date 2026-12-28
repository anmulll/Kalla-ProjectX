<?php

namespace App\Http\Controllers;

use App\Enums\ProjectStatus;
use App\Models\Project;
use App\Models\ProjectTemplate;
use App\Support\Present;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class TemplateController extends Controller
{
    public function index(Request $request): Response
    {
        Gate::authorize('create', Project::class);

        return Inertia::render('templates', [
            'templates' => Present::templates($request->user()),
            'managers' => ProjectController::managersOf($request->user()),
        ]);
    }

    /** Menyimpan susunan proyek ini sebagai template unitnya. */
    public function store(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('saveTemplate', $project);
        $data = $request->validate(['name' => 'required|string|max:255', 'description' => 'nullable|string|max:500']);
        if (ProjectTemplate::where('unit_id', $project->unit_id)->where('name', $data['name'])->exists()) {
            throw ValidationException::withMessages(['name' => 'Unit Anda sudah punya template dengan nama ini.']);
        }
        ProjectTemplate::fromProject($project, $request->user(), $data['name'], $data['description'] ?? null);

        return back()->with('message', 'Template disimpan. Pilih template ini saat mengajukan proyek.');
    }

    /** Mengisi proyek berjalan yang belum punya tugas. */
    public function apply(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('manage', $project);
        $template = ProjectTemplate::visibleTo($request->user())->find($request->validate(['template_id' => 'required|integer'])['template_id']);
        if (! $template) {
            throw ValidationException::withMessages(['template_id' => 'Template ini sudah tidak tersedia.']);
        }
        DB::transaction(function () use ($project, $template, $request) {
            $project = Project::whereKey($project->id)->lockForUpdate()->firstOrFail();
            if ($project->tasks()->exists()) {
                throw ValidationException::withMessages(['template_id' => 'Proyek ini sudah punya tugas. Template hanya untuk proyek yang masih kosong.']);
            }
            $template->applyTo($project, $request->user());
        });

        return back()->with('message', 'Tugas dibuat dari template. Tentukan penanggung jawabnya.');
    }

    public function destroy(Request $request, ProjectTemplate $template): RedirectResponse
    {
        abort_unless($template->canDelete($request->user()), 403);
        if (Project::where('template_id', $template->id)->where('status', ProjectStatus::Diajukan)->exists()) {
            throw ValidationException::withMessages(['template' => 'Template ini dipilih proyek yang masih menunggu persetujuan. Hapus setelah pengajuannya diputuskan.']);
        }
        $template->delete();

        return back()->with('message', 'Template dihapus.');
    }
}
