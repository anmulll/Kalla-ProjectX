<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Isian draf yang belum ada isinya. Kolom aslinya sementara diisi angka pengganti.
        Schema::table('projects', fn (Blueprint $table) => $table->json('draft_missing')->nullable());
    }

    public function down(): void
    {
        Schema::table('projects', fn (Blueprint $table) => $table->dropColumn('draft_missing'));
    }
};
