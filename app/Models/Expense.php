<?php

namespace App\Models;

use App\Support\Present;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Validation\Rule;

/** Satu pengeluaran proyek. Jumlah semuanya adalah realisasi, projects.spent. */
class Expense extends Model
{
    /** Kategori biaya yang sama untuk semua unit, dipakai rencana dan pengeluaran. */
    public const CATEGORIES = ['Tenaga kerja', 'Material', 'Peralatan', 'Jasa dan vendor', 'Perizinan', 'Operasional', 'Lain-lain'];

    public const MESSAGES = ['spent_on.before_or_equal' => 'Tanggal pengeluaran tidak boleh setelah hari ini.'];

    protected $guarded = [];

    /** Isian pengeluaran, dari formulir maupun dari Excel. */
    public static function rules(): array
    {
        return [
            'category' => ['required', Rule::in(self::CATEGORIES)],
            'amount' => 'required|integer|min:1|max:1000000000000000',
            'spent_on' => 'required|date_format:Y-m-d|after:2000-01-01|before_or_equal:today',
            'note' => 'required|string|max:255',
        ];
    }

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
