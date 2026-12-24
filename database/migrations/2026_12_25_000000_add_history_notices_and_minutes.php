<?php

use App\Support\History;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('project_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained();
            $table->string('kind', 20);
            $table->text('text');
            $table->text('detail')->nullable();
            $table->timestamps();
            $table->index(['project_id', 'created_at']);
        });

        Schema::create('notices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('project_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('kind', 20);
            $table->text('title');
            $table->text('body')->nullable();
            $table->string('url');
            $table->dateTime('read_at')->nullable();
            $table->timestamps();
            $table->index(['user_id', 'read_at']);
        });

        Schema::table('events', function (Blueprint $table) {
            $table->text('minutes')->nullable();
            // Satu keputusan per baris.
            $table->text('decisions')->nullable();
            $table->foreignId('minutes_by')->nullable()->constrained('users');
            $table->dateTime('minutes_at')->nullable();
        });

        // Tindak lanjut meeting: tugas mengingat meeting dan keputusan asalnya.
        Schema::table('tasks', function (Blueprint $table) {
            $table->foreignId('event_id')->nullable()->constrained()->nullOnDelete();
            $table->string('decision')->nullable();
        });

        History::rebuild();
    }

    public function down(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->dropConstrainedForeignId('event_id');
            $table->dropColumn('decision');
        });
        Schema::table('events', function (Blueprint $table) {
            $table->dropConstrainedForeignId('minutes_by');
            $table->dropColumn(['minutes', 'decisions', 'minutes_at']);
        });
        Schema::dropIfExists('notices');
        Schema::dropIfExists('project_logs');
    }
};
