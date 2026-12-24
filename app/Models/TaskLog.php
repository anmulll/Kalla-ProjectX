<?php

namespace App\Models;

use App\Enums\TaskStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Satu baris riwayat tugas. type: status, catatan, bukti, hapus (bukti), atau ubah (rincian). */
class TaskLog extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return ['status' => TaskStatus::class];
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
