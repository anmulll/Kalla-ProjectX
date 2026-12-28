<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('manages_accounts')->default(false);
            $table->boolean('must_change_password')->default(false);
            $table->timestamp('disabled_at')->nullable();
        });

        Schema::create('account_logs', function (Blueprint $table) {
            $table->id();
            // Kosong bila dilakukan lewat perintah di server.
            $table->foreignId('user_id')->nullable()->constrained();
            $table->string('text');
            $table->text('detail')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('account_logs');
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn(['manages_accounts', 'must_change_password', 'disabled_at']));
    }
};
