<?php

namespace App\Http\Middleware;

use App\Models\Notice;
use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/** Menandai setiap penyimpanan yang berhasil. Layar lain memuat ulang isinya hanya bila tandanya berubah. */
class TrackChanges
{
    private const KEY = 'perubahan';

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);
        if (! $request->isMethodSafe() && empty($response->exception)) {
            Cache::forever(self::KEY, Str::random(8));
        }

        return $response;
    }

    /** Berubah juga saat hari berganti dan saat notifikasi pengguna ini bertambah atau dibaca. */
    public static function pulse(User $user): string
    {
        $unread = Notice::where('user_id', $user->id)->whereNull('read_at')->count();

        return implode('.', [Cache::get(self::KEY, '0'), today()->format('Ymd'), $unread]);
    }
}
