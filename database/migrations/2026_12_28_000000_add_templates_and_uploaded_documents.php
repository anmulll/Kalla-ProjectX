<?php

use App\Support\StandardTemplates;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('project_templates', function (Blueprint $table) {
            $table->id();
            // Kosong: template bawaan yang bisa dipakai semua unit.
            $table->foreignId('unit_id')->nullable()->constrained();
            $table->foreignId('created_by')->nullable()->constrained('users');
            $table->string('name');
            $table->string('description', 500)->nullable();
            $table->json('content');
            $table->timestamps();
        });
        StandardTemplates::install();

        Schema::table('projects', fn (Blueprint $table) => $table->foreignId('template_id')->nullable()->constrained('project_templates')->nullOnDelete());

        // Dokumen berupa tautan (url) atau berkas yang diunggah (path). Berkasnya di storage/app/private/dokumen.
        Schema::table('documents', function (Blueprint $table) {
            $table->string('url', 2000)->nullable()->change();
            $table->string('path')->nullable();
            $table->string('mime', 100)->nullable();
            $table->unsignedBigInteger('size')->nullable();
        });
    }

    public function down(): void
    {
        DB::table('documents')->whereNull('url')->delete();
        Schema::table('documents', function (Blueprint $table) {
            $table->dropColumn(['path', 'mime', 'size']);
            $table->string('url', 2000)->nullable(false)->change();
        });
        Schema::table('projects', fn (Blueprint $table) => $table->dropConstrainedForeignId('template_id'));
        Schema::dropIfExists('project_templates');
    }
};
