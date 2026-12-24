<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Anggaran saat proyek diajukan, patokan batas kenaikan yang cukup disetujui Kepala Unit.
        Schema::table('projects', function (Blueprint $table) {
            $table->unsignedBigInteger('initial_budget')->default(0)->after('budget');
        });
        DB::table('projects')->update(['initial_budget' => DB::raw(
            "COALESCE((SELECT CAST(a.old_value AS UNSIGNED) FROM approvals a WHERE a.project_id = projects.id AND a.type = 'anggaran' AND a.status = 'disetujui' ORDER BY a.id LIMIT 1), budget)"
        )]);

        Schema::table('feedback', function (Blueprint $table) {
            $table->string('reply', 500)->nullable();
            $table->foreignId('handled_by')->nullable()->constrained('users');
            $table->dateTime('handled_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('feedback', function (Blueprint $table) {
            $table->dropConstrainedForeignId('handled_by');
            $table->dropColumn(['reply', 'handled_at']);
        });
        Schema::table('projects', fn (Blueprint $table) => $table->dropColumn('initial_budget'));
    }
};
