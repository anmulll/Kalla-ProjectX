<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Halaman tugas pindah ke /tugas. Notifikasi lama dicocokkan menurut alamatnya, jadi alamatnya ikut dipindah. */
return new class extends Migration
{
    public function up(): void
    {
        foreach (DB::table('notices')->where('url', 'like', '/proyek/%/tugas%')->get(['id', 'url']) as $notice) {
            $url = preg_replace(['#^/proyek/\d+/tugas/(\d+)$#', '#^/proyek/(\d+)/tugas$#'], ['/tugas/$1', '/tugas/proyek/$1'], $notice->url);
            DB::table('notices')->where('id', $notice->id)->update(['url' => $url]);
        }
    }
};
