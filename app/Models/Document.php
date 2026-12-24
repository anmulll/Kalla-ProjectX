<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Document extends Model
{
    public const KINDS = ['Kontrak', 'Laporan', 'Gambar', 'Notulen', 'Lainnya'];

    protected $guarded = [];

    public function adder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'added_by');
    }
}
