<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Validation\Rule;

class Document extends Model
{
    public const KINDS = ['Kontrak', 'Laporan', 'Gambar', 'Notulen', 'Lainnya'];

    protected $guarded = [];

    /** Isian tautan baru, dari halaman Dokumen maupun dari halaman tugas. */
    public static function rules(): array
    {
        return [
            'name' => 'required|string|max:255',
            'kind' => ['required', Rule::in(self::KINDS)],
            'url' => 'required|url:http,https|max:2000',
        ];
    }

    public function tasks(): BelongsToMany
    {
        return $this->belongsToMany(Task::class);
    }

    public function adder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'added_by');
    }
}
