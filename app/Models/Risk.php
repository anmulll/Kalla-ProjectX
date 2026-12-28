<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Hal yang mungkin mengganggu proyek, beserta cara mencegah atau menanganinya. */
class Risk extends Model
{
    public const STATUSES = ['terbuka', 'terjadi', 'ditutup'];

    private const SCALE = [1 => 'rendah', 2 => 'sedang', 3 => 'tinggi'];

    protected $guarded = [];

    protected $attributes = ['status' => 'terbuka'];

    protected function casts(): array
    {
        return ['likelihood' => 'integer', 'impact' => 'integer'];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    /** Kemungkinan dikali dampak: 6 ke atas tinggi, 3 dan 4 sedang, sisanya rendah. */
    public function level(): string
    {
        $score = $this->likelihood * $this->impact;

        return match (true) {
            $score >= 6 => 'tinggi',
            $score >= 3 => 'sedang',
            default => 'rendah',
        };
    }

    public function rating(): string
    {
        return 'Kemungkinan '.self::SCALE[$this->likelihood].', dampak '.self::SCALE[$this->impact];
    }
}
