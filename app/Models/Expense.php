<?php

namespace App\Models;

use App\Support\Present;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Satu pengeluaran proyek. Jumlah semuanya adalah realisasi, projects.spent. */
class Expense extends Model
{
    /** Kategori biaya yang sama untuk semua unit, dipakai rencana dan pengeluaran. */
    public const CATEGORIES = ['Tenaga kerja', 'Material', 'Peralatan', 'Jasa dan vendor', 'Perizinan', 'Operasional', 'Lain-lain'];

    protected $guarded = [];

    protected function casts(): array
    {
        return ['amount' => 'integer', 'spent_on' => 'date'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** Untuk riwayat proyek: "Rp 12.000.000 untuk Material, 3 Des 2026". */
    public function summary(): string
    {
        return Present::rupiah($this->amount)." untuk $this->category, {$this->spent_on->translatedFormat('j M Y')}\n$this->note";
    }
}
