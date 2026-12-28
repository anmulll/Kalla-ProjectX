<?php

namespace App\Models;

use App\Enums\TaskStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Collection;

/** Satu baris riwayat tugas. type: status, catatan, bukti, hapus (bukti), ubah (rincian), kembali (dikembalikan manajer), atau terima (diterima manajer). */
class TaskLog extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return ['status' => TaskStatus::class];
    }

    /** Waktu terakhir tiap tugas ditandai selesai. Tugas tanpa catatan tidak ikut. */
    public static function finishDates(array $taskIds): Collection
    {
        return self::whereIn('task_id', $taskIds)->where('status', TaskStatus::Selesai)
            ->selectRaw('task_id, MAX(created_at) as at')->groupBy('task_id')->pluck('at', 'task_id');
    }

    public function task(): BelongsTo
    {
        return $this->belongsTo(Task::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
