<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Rencana anggaran: satu angka per kategori.
        Schema::create('budget_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->string('category', 30);
            $table->unsignedBigInteger('amount');
            $table->timestamps();
            $table->unique(['project_id', 'category']);
        });

        Schema::create('expenses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained();
            $table->string('category', 30);
            $table->unsignedBigInteger('amount');
            $table->date('spent_on');
            $table->string('note');
            $table->timestamps();
            $table->index(['project_id', 'spent_on']);
        });

        Schema::create('task_dependencies', function (Blueprint $table) {
            $table->foreignId('task_id')->constrained()->cascadeOnDelete();
            $table->foreignId('depends_on_id')->constrained('tasks')->cascadeOnDelete();
            $table->primary(['task_id', 'depends_on_id']);
        });

        Schema::create('risks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->foreignId('owner_id')->constrained('users');
            $table->string('title');
            // 1 rendah, 2 sedang, 3 tinggi.
            $table->unsignedTinyInteger('likelihood');
            $table->unsignedTinyInteger('impact');
            $table->text('mitigation');
            $table->string('status', 20)->default('terbuka');
            $table->timestamps();
        });

        // Realisasi sekarang dihitung dari pengeluaran. Angka yang sudah tercatat menjadi satu pengeluaran awal, supaya totalnya tetap.
        foreach (DB::table('projects')->where('spent', '>', 0)->get() as $project) {
            DB::table('expenses')->insert([
                'project_id' => $project->id, 'user_id' => $project->manager_id, 'category' => 'Lain-lain', 'amount' => $project->spent,
                'spent_on' => substr($project->updated_at ?? now()->toDateString(), 0, 10), 'note' => 'Realisasi sebelum pengeluaran dirinci',
                'created_at' => now(), 'updated_at' => now(),
            ]);
        }
    }

    public function down(): void
    {
        foreach (['risks', 'task_dependencies', 'expenses', 'budget_items'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
