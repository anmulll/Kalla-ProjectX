<?php

use App\Support\StandardTemplates;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Hanya Departemen ICT yang mengerjakan proyek. Unit lain menjadi pengguna hasilnya, dan Kepala ICT memutuskan sendiri. */
    public function up(): void
    {
        $ict = DB::table('units')->where('name', 'Departemen ICT')->value('id');
        $staff = fn () => DB::table('users')->where('unit_id', $ict)->whereNotNull('unit_id');
        $staff()->where('role', 'kepala_unit')->update(['role' => 'kepala_ict']);
        $staff()->update(['unit_id' => null, 'role' => DB::raw("IF(role IN ('kepala_ict', 'manajer', 'anggota'), role, 'pengguna')")]);
        // Yang tersisa bukan orang ICT.
        DB::table('users')->where(fn ($q) => $q->whereNotNull('unit_id')->orWhereIn('role', ['direksi', 'pemantau', 'kepala_unit']))->update(['role' => 'pengguna']);

        Schema::table('projects', function (Blueprint $table) {
            // Unit yang memakai hasil proyek. Kosong: semua unit.
            $table->unsignedBigInteger('unit_id')->nullable()->change();
            $table->dropColumn('initial_budget');
        });
        // Dulu berarti unit pelaksananya, jadi penggunanya belum diketahui.
        DB::table('projects')->where('unit_id', $ict)->whereNotNull('unit_id')->update(['unit_id' => null]);

        Schema::table('approvals', function (Blueprint $table) {
            $table->dropConstrainedForeignId('endorsed_by');
            $table->dropColumn('endorsed_at');
        });
        Schema::table('project_templates', fn (Blueprint $table) => $table->dropConstrainedForeignId('unit_id'));
        DB::table('project_templates')->whereNull('created_by')->delete();
        StandardTemplates::install();
    }

    // Peran dan unit lama tidak disimpan, jadi kembali ke sebelumnya hanya lewat cadangan database.
};
