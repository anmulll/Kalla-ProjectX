<?php

namespace App\Http\Controllers;

use App\Enums\ApprovalStatus;
use App\Enums\ProjectStatus;
use App\Models\Approval;
use App\Models\Project;
use App\Support\Present;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $visible = Project::visibleTo($request->user());

        return Inertia::render('dashboard', [
            'projects' => (clone $visible)->where('status', ProjectStatus::Berjalan)
                ->withHealth()->with(['unit', 'manager'])->orderBy('start_date')->get()
                ->map(Present::project(...)),
            'waiting' => Approval::where('status', ApprovalStatus::Menunggu)
                ->whereIn('project_id', (clone $visible)->select('id'))->with('project.unit')->get()
                ->map(fn (Approval $a) => ['unit' => $a->project->unit->name, 'sector' => $a->project->unit->sector]),
        ]);
    }
}
