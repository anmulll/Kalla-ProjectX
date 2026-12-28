<?php

namespace App\Policies;

use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Models\Project;
use App\Models\User;

class ProjectPolicy
{
    public function view(User $user, Project $project): bool
    {
        return Project::visibleTo($user)->whereKey($project->id)->exists();
    }

    public function create(User $user): bool
    {
        return in_array($user->role, [Role::KepalaIct, Role::Manajer], true);
    }

    /** Mengelola tugas, tim, dokumen, rincian anggaran, risiko, dan mengajukan perubahan. */
    public function manage(User $user, Project $project): bool
    {
        return $project->isManagedBy($user) && $this->active($project);
    }

    /** Yang baru boleh setelah proyek berjalan: mencatat pengeluaran dan serah terima. */
    public function run(User $user, Project $project): bool
    {
        return $project->isManagedBy($user) && $project->status === ProjectStatus::Berjalan;
    }

    private function active(Project $project): bool
    {
        return $project->isDraft() || in_array($project->status, [ProjectStatus::Persiapan, ProjectStatus::Berjalan], true);
    }

    public function addEvent(User $user, Project $project): bool
    {
        return $this->manage($user, $project)
            || ($user->role === Role::KepalaIct && $this->active($project));
    }

    /** Menunda, melanjutkan, membatalkan, atau membuka lagi proyek. */
    public function changeStatus(User $user, Project $project): bool
    {
        return $project->isManagedBy($user) && $project->status->next() !== [];
    }

    /** Memperbaiki proyek yang ditolak atau ditarik, lalu mengajukannya lagi. */
    public function resubmit(User $user, Project $project): bool
    {
        return in_array($project->status, [ProjectStatus::Ditolak, ProjectStatus::Ditarik], true)
            && ($project->isManagedBy($user) || $this->assignManager($user, $project));
    }

    /** Memasangkan repo GitHub. Aktivitas repo hanya untuk orang ICT, lihat ProjectController::show. */
    public function linkRepo(User $user, Project $project): bool
    {
        return $project->isManagedBy($user) || $user->role === Role::KepalaIct;
    }

    public function assignManager(User $user, Project $project): bool
    {
        return $user->role === Role::KepalaIct;
    }

    public function saveTemplate(User $user, Project $project): bool
    {
        return ($project->isManagedBy($user) || $this->assignManager($user, $project)) && $project->tasks()->exists();
    }

    public function answerFeedback(User $user, Project $project): bool
    {
        return $project->isManagedBy($user);
    }
}
