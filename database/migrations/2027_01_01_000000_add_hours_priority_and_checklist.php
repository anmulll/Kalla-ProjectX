<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            // Perkiraan jam kerja seluruh tugas. null: belum diperkirakan.
            $table->unsignedSmallInteger('hours')->nullable();
            $table->string('priority', 10)->default('normal');
        });
        Schema::table('users', fn (Blueprint $table) => $table->unsignedTinyInteger('weekly_hours')->default(40));
        Schema::create('task_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('task_id')->constrained()->cascadeOnDelete();
            $table->string('text');
            $table->boolean('done')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('task_items');
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('weekly_hours'));
        Schema::table('tasks', fn (Blueprint $table) => $table->dropColumn(['hours', 'priority']));
    }
};
