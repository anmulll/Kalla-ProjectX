<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Satu perubahan pada akun atau unit. text dibaca setelah nama pelakunya. Kata sandi tidak pernah ditulis di sini. */
class AccountLog extends Model
{
    protected $guarded = [];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** by null: lewat perintah di server. */
    public static function record(?User $by, string $text, ?string $detail = null): void
    {
        self::create(['user_id' => $by?->id, 'text' => $text, 'detail' => $detail]);
    }
}
