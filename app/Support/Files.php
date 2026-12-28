<?php

namespace App\Support;

use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Berkas yang diunggah pengguna. Disimpan di luar folder publik, jadi hanya bisa dibuka lewat aplikasi. */
class Files
{
    /** Untuk bukti tugas dan dokumen proyek. */
    public const TYPES = 'jpg,jpeg,png,webp,pdf,docx,xlsx,pptx';

    /** Isi dan nama berkas sama-sama diperiksa, supaya berkas lain tidak bisa menyamar. */
    public static function rule(int $megabytes): string
    {
        return 'file|max:'.$megabytes * 1024 .'|mimes:'.self::TYPES.'|extensions:'.self::TYPES;
    }

    public static function open(string $path, string $name, string $mime): StreamedResponse
    {
        abort_unless(Storage::exists($path), 404);
        // Hanya gambar dan PDF yang dibuka di browser, sisanya diunduh.
        $inline = str_starts_with($mime, 'image/') || $mime === 'application/pdf';

        return Storage::response($path, $name, [
            'Content-Type' => $mime,
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, max-age=3600',
        ], $inline ? 'inline' : 'attachment');
    }
}
