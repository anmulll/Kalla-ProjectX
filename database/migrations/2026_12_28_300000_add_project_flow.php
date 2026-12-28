<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table) {
            // Tenggat saat proyek diajukan, patokan batas mundur yang cukup disetujui Kepala Unit.
            $table->date('initial_end_date')->nullable()->after('end_date');
        });
        DB::table('projects')->update(['initial_end_date' => DB::raw(
            "COALESCE((SELECT CAST(a.old_value AS DATE) FROM approvals a WHERE a.project_id = projects.id AND a.type = 'jadwal' AND a.status = 'disetujui' ORDER BY a.id LIMIT 1), end_date)"
        )]);
        Schema::table('projects', fn (Blueprint $table) => $table->date('initial_end_date')->nullable(false)->change());

        Schema::table('tasks', function (Blueprint $table) {
            // Tenggat rencana, patokan keterlambatan proyek. due_date adalah tenggat yang dikerjakan orangnya.
            $table->date('planned_due_date')->nullable()->after('due_date');
            $table->dateTime('blocked_at')->nullable()->after('blocked_reason');
            // Hasilnya sudah diterima manajer.
            $table->dateTime('checked_at')->nullable()->after('returned_reason');
        });
        DB::table('tasks')->update([
            'planned_due_date' => DB::raw('due_date'),
            'checked_at' => DB::raw("IF(status = 'selesai', updated_at, NULL)"),
            'blocked_at' => DB::raw("IF(status = 'terhambat', COALESCE((SELECT MAX(l.created_at) FROM task_logs l WHERE l.task_id = tasks.id AND l.status = 'terhambat'), updated_at), NULL)"),
            'updated_at' => DB::raw('updated_at'),
        ]);
        Schema::table('tasks', fn (Blueprint $table) => $table->date('planned_due_date')->nullable(false)->change());

        // Tenggat baru yang ikut diajukan saat melanjutkan proyek.
        Schema::table('approvals', fn (Blueprint $table) => $table->date('new_end_date')->nullable()->after('new_value'));
    }

    public function down(): void
    {
        Schema::table('approvals', fn (Blueprint $table) => $table->dropColumn('new_end_date'));
        Schema::table('tasks', fn (Blueprint $table) => $table->dropColumn(['planned_due_date', 'blocked_at', 'checked_at']));
        Schema::table('projects', fn (Blueprint $table) => $table->dropColumn('initial_end_date'));
    }
};
