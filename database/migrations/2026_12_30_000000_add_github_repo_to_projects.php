<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Repo pengembangan proyek, ditulis "pemilik/nama".
        Schema::table('projects', fn (Blueprint $table) => $table->string('github_repo', 140)->nullable());
    }

    public function down(): void
    {
        Schema::table('projects', fn (Blueprint $table) => $table->dropColumn('github_repo'));
    }
};
