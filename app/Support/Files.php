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

        $response = Storage::response($path, $name, [
            'Content-Type' => $mime,
            'X-Content-Type-Options' => 'nosniff',
        ], $inline ? 'inline' : 'attachment');
        // Thumbnail boleh disimpan browser asalkan selalu ditanyakan dulu ke server, jadi hak aksesnya tetap diperiksa. Isi berkas unggahan tidak pernah berubah.
        // Hanya untuk <img>: foto yang dibuka sebagai halaman bisa muncul lagi lewat tombol Back tanpa bertanya.
        if (str_starts_with($mime, 'image/') && request()->header('Sec-Fetch-Dest') === 'image') {
            $response->setPrivate()->setEtag(md5($path))->headers->addCacheControlDirective('no-cache');
            $response->isNotModified(request());
        }

        return $response;
    }
}
