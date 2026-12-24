<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('units', function (Blueprint $table) {
            $table->id();
            $table->string('name')->unique();
            $table->string('sector');
            $table->timestamps();
        });

        Schema::table('users', function (Blueprint $table) {
            $table->string('role', 20);
            $table->foreignId('unit_id')->nullable()->constrained();
        });

        Schema::create('projects', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->text('description')->nullable();
            $table->foreignId('unit_id')->constrained();
            $table->foreignId('manager_id')->constrained('users');
            $table->string('status', 20)->index();
            $table->date('start_date');
            $table->date('end_date');
            $table->unsignedBigInteger('budget');
            $table->unsignedBigInteger('spent')->default(0);
            $table->timestamps();
        });

        Schema::create('project_member', function (Blueprint $table) {
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->primary(['project_id', 'user_id']);
        });

        Schema::create('tasks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->foreignId('assignee_id')->constrained('users');
            $table->string('phase', 60);
            $table->string('title');
            $table->date('start_date');
            $table->date('due_date');
            $table->string('status', 20);
            $table->string('blocked_reason', 500)->nullable();
            $table->timestamps();
            $table->index(['project_id', 'status', 'due_date']);
        });

        Schema::create('events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('created_by')->constrained('users');
            $table->string('type', 20);
            $table->string('title');
            $table->dateTime('starts_at')->index();
            $table->dateTime('ends_at');
            $table->string('location')->nullable();
            $table->timestamps();
        });

        Schema::create('event_attendee', function (Blueprint $table) {
            $table->foreignId('event_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->primary(['event_id', 'user_id']);
        });

        Schema::create('approvals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->foreignId('requested_by')->constrained('users');
            $table->string('type', 20);
            $table->string('old_value', 30)->nullable();
            $table->string('new_value', 30)->nullable();
            $table->string('reason', 1000);
            $table->string('status', 20)->index();
            $table->foreignId('decided_by')->nullable()->constrained('users');
            $table->string('note', 1000)->nullable();
            $table->dateTime('decided_at')->nullable();
            $table->timestamps();
        });

        Schema::create('documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->foreignId('added_by')->constrained('users');
            $table->string('name');
            $table->string('kind', 30);
            $table->string('url', 2000);
            $table->timestamps();
        });

        Schema::create('feedback', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->foreignId('author_id')->constrained('users');
            $table->text('body');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        foreach (['feedback', 'documents', 'approvals', 'event_attendee', 'events', 'tasks', 'project_member', 'projects'] as $table) {
            Schema::dropIfExists($table);
        }
        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('unit_id');
            $table->dropColumn('role');
        });
        Schema::dropIfExists('units');
    }
};
