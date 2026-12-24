<?php

namespace App\Models;

use App\Enums\ProjectStatus;
use App\Enums\TaskStatus;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Task extends Model
{
    /** Jumlah tugas aktif dalam seminggu yang dianggap kelebihan beban. */
    public const OVERLOAD = 5;

    protected $guarded = [];

    protected function casts(): array
    {
        return ['status' => TaskStatus::class, 'start_date' => 'date', 'due_date' => 'date'];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assignee_id');
    }

    /** Keadaan satu potongan batang progres. Lewat tenggat lebih penting daripada statusnya. */
    public function step(): string
    {
        return $this->status !== TaskStatus::Selesai && $this->due_date->lt(today()) ? 'terlambat' : $this->status->value;
    }

    /** Tugas belum selesai di proyek yang sedang berjalan. */
    public function scopeOpen(Builder $query): void
    {
        $query->where('tasks.status', '!=', TaskStatus::Selesai)
            ->whereHas('project', fn (Builder $q) => $q->where('status', ProjectStatus::Berjalan));
    }

    /** Tugas terbuka yang jadwalnya menyentuh minggu ini atau sudah lewat tenggat. */
    public function scopeActiveThisWeek(Builder $query): void
    {
        // Tugas terbuka dengan tenggat sebelum minggu ini pasti sudah lewat, jadi cukup memeriksa tanggal mulainya.
        $query->open()->where('tasks.start_date', '<=', today()->endOfWeek());
    }
}
