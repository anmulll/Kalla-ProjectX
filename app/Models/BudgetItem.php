<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Rencana anggaran satu kategori di satu proyek. */
class BudgetItem extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return ['amount' => 'integer'];
    }
}
