<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Persetujuan Kepala Unit atas perubahan anggaran, sebelum diputuskan Direksi. */
    public function up(): void
    {
        Schema::table('approvals', function (Blueprint $table) {
            $table->foreignId('endorsed_by')->nullable()->constrained('users');
            $table->dateTime('endorsed_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('approvals', function (Blueprint $table) {
            $table->dropConstrainedForeignId('endorsed_by');
            $table->dropColumn('endorsed_at');
        });
    }
};
