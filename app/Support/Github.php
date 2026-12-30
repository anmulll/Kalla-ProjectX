<?php

namespace App\Support;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

/** Aktivitas satu repo GitHub, hanya dibaca. Disimpan sebentar supaya batas permintaan GitHub tidak cepat habis. */
class Github
{
    public const WEEKS = 26;

    /** shortcut: paling banyak 500 commit per repo; bila kurang, pakai statistik GitHub. */
    private const PAGES = 5;

    public static function activity(string $repo): array
    {
        // Cache tidak mengembalikan objek, jadi isinya array saja dan diubah di sini.
        $data = Cache::get("github:$repo") ?? self::load($repo);
        if (isset($data['days'])) {
            $data['days'] = (object) $data['days'];
        }

        return $data;
    }

    private static function load(string $repo): array
    {
        try {
            $data = self::fetch($repo);
            $keep = now()->addMinutes(10);
        } catch (RequestException $e) {
            $data = ['error' => match ($e->response->status()) {
                404 => 'Repo tidak ditemukan, atau token tidak punya akses ke repo ini.',
                401 => 'Token GitHub tidak valid.',
                403, 429 => 'Rate limit GitHub habis. Coba lagi beberapa saat.',
                default => 'GitHub sedang tidak bisa diakses.',
            }];
            $keep = now()->addMinute();
        } catch (ConnectionException) {
            $data = ['error' => 'GitHub sedang tidak bisa diakses.'];
            $keep = now()->addMinute();
        }
        Cache::put("github:$repo", $data, $keep);

        return $data;
    }

    private static function get(string $path, array $query = []): Response
    {
        return Http::baseUrl('https://api.github.com')
            ->withHeaders(['Accept' => 'application/vnd.github+json', 'X-GitHub-Api-Version' => '2022-11-28'])
            ->withUserAgent('ProjectX')
            ->when(self::token($path), fn ($http, $token) => $http->withToken($token))
            ->timeout(10)
            ->get($path, $query);
    }

    /** Token server hanya untuk repo yang diizinkan, supaya Project Manager tidak bisa membaca repo privat mana pun dengan menautkannya. */
    private static function token(string $path): ?string
    {
        [, , $owner, $name] = explode('/', strtolower($path)) + [2 => '', 3 => ''];
        $allowed = array_map(trim(...), explode(',', strtolower((string) config('services.github.allowed'))));

        return array_intersect([$owner, "$owner/$name"], array_filter($allowed)) ? config('services.github.token') : null;
    }

    private static function fetch(string $repo): array
    {
        $info = self::get("/repos/$repo")->throw();
        $since = today()->startOfWeek()->subWeeks(self::WEEKS - 1);

        $commits = collect();
        $more = false;
        for ($page = 1; $page <= self::PAGES; $page++) {
            $response = self::get("/repos/$repo/commits", ['since' => $since->toIso8601String(), 'per_page' => 100, 'page' => $page]);
            // 409: repo belum punya commit.
            if ($response->status() === 409) {
                break;
            }
            $commits->push(...$response->throw()->json());
            $more = count($response->json()) === 100;
            if (! $more) {
                break;
            }
        }
        $commits = $commits->map(fn (array $c) => [
            'sha' => substr($c['sha'], 0, 7),
            'message' => strtok($c['commit']['message'], "\n") ?: '',
            'author' => $c['author']['login'] ?? $c['commit']['author']['name'],
            'at' => Carbon::parse($c['commit']['author']['date'])->timezone(config('app.timezone'))->format('Y-m-d H:i'),
            'url' => $c['html_url'],
        ]);

        $pulls = collect(self::get("/repos/$repo/pulls", ['state' => 'open', 'per_page' => 30])->throw()->json());
        $release = self::get("/repos/$repo/releases", ['per_page' => 1])->throw()->json(0);

        return [
            'name' => $info['full_name'],
            'url' => $info['html_url'],
            'private' => $info['private'],
            'commits' => $commits->count(),
            'truncated' => $more,
            'since' => $since->toDateString(),
            'days' => $commits->countBy(fn (array $c) => substr($c['at'], 0, 10))->all(),
            'recent' => $commits->take(5)->values()->all(),
            'authors' => $commits->countBy('author')->sortDesc()->map(fn (int $count, string $name) => ['name' => $name, 'count' => $count])->values()->all(),
            'pullCount' => $pulls->count(),
            'pulls' => $pulls->take(5)->map(fn (array $p) => [
                'number' => $p['number'], 'title' => $p['title'], 'author' => $p['user']['login'] ?? '', 'draft' => $p['draft'] ?? false,
                'at' => substr($p['created_at'], 0, 10), 'url' => $p['html_url'],
            ])->values()->all(),
            'release' => $release ? ['name' => $release['tag_name'], 'at' => substr($release['published_at'] ?? $release['created_at'], 0, 10), 'url' => $release['html_url']] : null,
        ];
    }
}
