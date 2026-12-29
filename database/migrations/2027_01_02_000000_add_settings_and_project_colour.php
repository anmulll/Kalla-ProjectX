<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Pengaturan ruang kerja: nama di menu samping dan awal minggu di linimasa.
        Schema::create('settings', function (Blueprint $table) {
            $table->string('key', 40)->primary();
            $table->string('value');
        });
        // null: warnanya mengikuti nomor proyek, lihat Project::colour().
        Schema::table('projects', fn (Blueprint $table) => $table->unsignedTinyInteger('color')->nullable());
        // Peringatan yang dimatikan pengguna. null: semua menyala.
        Schema::table('users', fn (Blueprint $table) => $table->json('muted_alerts')->nullable());
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('muted_alerts'));
        Schema::table('projects', fn (Blueprint $table) => $table->dropColumn('color'));
        Schema::dropIfExists('settings');
    }
};
