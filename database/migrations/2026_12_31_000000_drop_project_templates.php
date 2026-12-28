<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Fitur template proyek dihapus. Tugas proyek baru datang dari PRD.
        Schema::table('projects', fn (Blueprint $table) => $table->dropConstrainedForeignId('template_id'));
        Schema::dropIfExists('project_templates');
    }

    // Isi templatenya tidak disimpan, jadi kembali ke sebelumnya hanya lewat cadangan database.
};
