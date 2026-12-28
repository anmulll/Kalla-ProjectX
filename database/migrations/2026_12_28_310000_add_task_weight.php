<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            // Lama rencananya dalam hari. Disimpan, supaya kemajuan proyek tidak berubah saat tanggal tugas digeser.
            $table->unsignedSmallInteger('weight')->default(1)->after('planned_due_date');
        });
        DB::table('tasks')->update([
            'weight' => DB::raw('GREATEST(1, DATEDIFF(planned_due_date, start_date) + 1)'),
            'updated_at' => DB::raw('updated_at'),
        ]);
    }

    public function down(): void
    {
        Schema::table('tasks', fn (Blueprint $table) => $table->dropColumn('weight'));
    }
};
