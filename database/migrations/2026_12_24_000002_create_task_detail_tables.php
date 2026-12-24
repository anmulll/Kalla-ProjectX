<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tasks', fn (Blueprint $table) => $table->text('description')->nullable());

        // Bukti pengerjaan. Berkasnya di storage/app/private/bukti, jadi hanya bisa dibuka lewat aplikasi.
        Schema::create('task_files', function (Blueprint $table) {
            $table->id();
            $table->foreignId('task_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained();
            $table->string('name');
            $table->string('path');
            $table->string('mime', 100);
            $table->unsignedBigInteger('size');
            $table->string('note')->nullable();
            $table->timestamps();
        });

        Schema::create('task_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('task_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained();
            $table->string('type', 20);
            $table->string('status', 20)->nullable();
            $table->text('body')->nullable();
            $table->timestamps();
        });

        Schema::create('document_task', function (Blueprint $table) {
            $table->foreignId('document_id')->constrained()->cascadeOnDelete();
            $table->foreignId('task_id')->constrained()->cascadeOnDelete();
            $table->primary(['document_id', 'task_id']);
        });
    }

    public function down(): void
    {
        foreach (['document_task', 'task_logs', 'task_files'] as $table) {
            Schema::dropIfExists($table);
        }
        Schema::table('tasks', fn (Blueprint $table) => $table->dropColumn('description'));
    }
};
