<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Satu langkah di checklist tugas. */
class TaskItem extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return ['done' => 'boolean'];
    }
}
