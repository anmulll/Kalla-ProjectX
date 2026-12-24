<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Satu baris riwayat proyek. text dimulai kata kerja dan dibaca setelah nama pelakunya: "Rahmat | mengubah realisasi". */
class ProjectLog extends Model
{
    /** Kelompok untuk saringan di halaman Riwayat. */
    public const KINDS = ['pengajuan', 'status', 'anggaran', 'tugas', 'meeting', 'tim', 'dokumen', 'feedback'];

    protected $guarded = [];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
