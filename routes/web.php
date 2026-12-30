<?php

use App\Http\Controllers\AccountController;
use App\Http\Controllers\ApprovalController;
use App\Http\Controllers\BudgetController;
use App\Http\Controllers\CalendarController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\DemoController;
use App\Http\Controllers\DocumentController;
use App\Http\Controllers\DraftController;
use App\Http\Controllers\ExcelController;
use App\Http\Controllers\FeedbackController;
use App\Http\Controllers\HomeController;
use App\Http\Controllers\KpiController;
use App\Http\Controllers\LoginController;
use App\Http\Controllers\MeetingController;
use App\Http\Controllers\MemberController;
use App\Http\Controllers\NoticeController;
use App\Http\Controllers\PasswordController;
use App\Http\Controllers\ProjectController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\RiskController;
use App\Http\Controllers\SearchController;
use App\Http\Controllers\SettingsController;
use App\Http\Controllers\TaskController;
use App\Http\Controllers\TaskDocumentController;
use App\Http\Controllers\TaskFileController;
use App\Http\Controllers\TaskItemController;
use App\Http\Controllers\TaskNoteController;
use App\Http\Controllers\TeamController;
use App\Http\Controllers\UnitController;
use App\Http\Middleware\EnsureAccountReady;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\TrackChanges;
use App\Support\Reminders;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::middleware('guest')->group(function () {
    Route::get('/masuk', [LoginController::class, 'create'])->name('login');
    Route::post('/masuk', [LoginController::class, 'store']);
});
// Di luar guest supaya presenter bisa langsung berganti peran.
Route::post('/demo/masuk', [LoginController::class, 'quick']);

Route::middleware(['auth', EnsureAccountReady::class, TrackChanges::class])->group(function () {
    // Ditanyakan setiap layar tiap 15 detik, jadi sengaja tidak memuat data halaman.
    Route::get('/denyut', function (Request $request) {
        Reminders::run($request->user());

        return ['pulse' => TrackChanges::pulse($request->user())];
    })->withoutMiddleware(HandleInertiaRequests::class);
    Route::post('/keluar', [LoginController::class, 'destroy'])->withoutMiddleware(TrackChanges::class);
    Route::post('/demo/reset', [DemoController::class, 'reset']);

    Route::get('/kata-sandi', [PasswordController::class, 'edit']);
    Route::put('/kata-sandi', [PasswordController::class, 'update']);

    Route::middleware('can:kelola-akun')->prefix('/akun')->group(function () {
        Route::get('/', [AccountController::class, 'index']);
        Route::post('/', [AccountController::class, 'store']);
        Route::get('/riwayat', [AccountController::class, 'history']);
        Route::get('/unit', [UnitController::class, 'index']);
        Route::post('/unit', [UnitController::class, 'store']);
        Route::patch('/unit/{unit}', [UnitController::class, 'update']);
        Route::delete('/unit/{unit}', [UnitController::class, 'destroy']);
        Route::patch('/{account}', [AccountController::class, 'update'])->whereNumber('account');
        Route::post('/{account}/sandi', [AccountController::class, 'password']);
        Route::post('/{account}/nonaktif', [AccountController::class, 'disable']);
        Route::post('/{account}/aktif', [AccountController::class, 'enable']);
    });

    Route::get('/', HomeController::class);
    Route::get('/ringkasan', DashboardController::class);
    Route::get('/tim', [TeamController::class, 'index']);
    Route::patch('/tim/{person}/jam', [TeamController::class, 'hours']);
    Route::get('/kinerja', KpiController::class);
    Route::get('/pengaturan', [SettingsController::class, 'index']);
    Route::put('/pengaturan', [SettingsController::class, 'workspace']);
    Route::put('/pengaturan/peringatan', [SettingsController::class, 'alerts']);
    Route::patch('/pengaturan/proyek/{project}/warna', [SettingsController::class, 'colour']);
    Route::get('/proyek', [ProjectController::class, 'index']);
    Route::post('/proyek', [ProjectController::class, 'store']);
    Route::get('/proyek/templat-prd', [DraftController::class, 'template']);
    Route::get('/proyek/ekspor', [ExcelController::class, 'projects']);
    Route::get('/cari', SearchController::class);
    Route::get('/tugas', [TaskController::class, 'index']);
    Route::get('/tugas/pilihan', [TaskController::class, 'choices']);
    Route::get('/kalender', [CalendarController::class, 'index']);
    Route::post('/kalender', [CalendarController::class, 'store']);
    Route::patch('/kalender/{event}', [CalendarController::class, 'update']);
    Route::delete('/kalender/{event}', [CalendarController::class, 'destroy']);
    Route::get('/laporan', [ReportController::class, 'units']);
    Route::get('/notifikasi', [NoticeController::class, 'index']);
    Route::post('/notifikasi/dibaca', [NoticeController::class, 'readAll'])->withoutMiddleware(TrackChanges::class);
    Route::get('/notifikasi/{notice}', [NoticeController::class, 'open']);
    Route::get('/persetujuan', [ApprovalController::class, 'index']);
    Route::post('/persetujuan/{approval}', [ApprovalController::class, 'decide']);
    Route::delete('/persetujuan/{approval}', [ApprovalController::class, 'withdraw']);

    // Semua yang menyangkut tugas berakar di /tugas.
    Route::prefix('/tugas/proyek/{project}')->group(function () {
        Route::get('/', [ProjectController::class, 'show'])->defaults('section', 'tugas');
        Route::post('/', [TaskController::class, 'store']);
        Route::get('/impor/{kind}', [ExcelController::class, 'blank'])->where('kind', 'tugas');
        Route::post('/impor/tugas', [ExcelController::class, 'tasks']);
    });
    // scopeBindings: bukti dan dokumen harus milik tugas di alamatnya.
    Route::prefix('/tugas/{task}')->whereNumber('task')->scopeBindings()->group(function () {
        Route::get('/', [TaskController::class, 'show']);
        Route::put('/', [TaskController::class, 'update']);
        Route::delete('/', [TaskController::class, 'destroy']);
        Route::patch('/status', [TaskController::class, 'status']);
        Route::patch('/jadwal', [TaskController::class, 'reschedule']);
        Route::post('/ceklis', [TaskItemController::class, 'store']);
        Route::patch('/ceklis/{item}', [TaskItemController::class, 'update']);
        Route::delete('/ceklis/{item}', [TaskItemController::class, 'destroy']);
        Route::post('/terima', [TaskController::class, 'check']);
        Route::post('/kembalikan', [TaskController::class, 'sendBack']);
        Route::post('/catatan', TaskNoteController::class)->middleware('throttle:kirim');
        Route::post('/bukti', [TaskFileController::class, 'store'])->middleware('throttle:kirim');
        Route::get('/bukti/{file}', [TaskFileController::class, 'show']);
        Route::delete('/bukti/{file}', [TaskFileController::class, 'destroy']);
        Route::post('/dokumen', [TaskDocumentController::class, 'store'])->middleware('throttle:kirim');
        Route::delete('/dokumen/{document}', [TaskDocumentController::class, 'destroy']);
    });
    // Alamat lama di bawah proyek, dari penanda halaman dan tautan yang sudah dibagikan.
    Route::get('/proyek/{project}/tugas', fn (int $project) => redirect("/tugas/proyek/$project"))->whereNumber('project');
    Route::get('/proyek/{project}/tugas/{task}', fn (int $project, int $task) => redirect("/tugas/$task"))->whereNumber(['project', 'task']);

    // scopeBindings: anggota dan dokumen harus milik proyek di alamatnya.
    Route::prefix('/proyek/{project}')->scopeBindings()->group(function () {
        // Tanpa bagian: ringkasan proyek. Dengan bagian: halaman detailnya.
        Route::get('/{section?}', [ProjectController::class, 'show'])->whereIn('section', ['timeline', 'meeting', 'tim', 'anggaran', 'risiko', 'dokumen', 'feedback', 'riwayat']);
        Route::get('/laporan', [ReportController::class, 'project']);
        Route::get('/meeting/{event}', [MeetingController::class, 'show']);
        Route::patch('/meeting/{event}/notulen', [MeetingController::class, 'minutes']);
        Route::put('/anggaran', [BudgetController::class, 'plan']);
        Route::post('/pengeluaran', [BudgetController::class, 'store']);
        Route::patch('/pengeluaran/{expense}', [BudgetController::class, 'update']);
        Route::delete('/pengeluaran/{expense}', [BudgetController::class, 'destroy']);
        Route::put('/draf', [DraftController::class, 'update']);
        Route::delete('/draf', [DraftController::class, 'destroy']);
        Route::post('/draf/prd', [DraftController::class, 'prd'])->middleware('throttle:kirim');
        Route::patch('/draf/pembagian', [DraftController::class, 'assignee']);
        Route::post('/draf/kirim', [DraftController::class, 'submit']);
        Route::post('/usulkan-pembagian', [DraftController::class, 'assign']);
        Route::post('/risiko', [RiskController::class, 'store']);
        Route::patch('/risiko/{risk}', [RiskController::class, 'update']);
        Route::delete('/risiko/{risk}', [RiskController::class, 'destroy']);
        Route::get('/ekspor', [ExcelController::class, 'project']);
        Route::get('/impor/{kind}', [ExcelController::class, 'blank'])->where('kind', 'pengeluaran');
        Route::post('/impor/pengeluaran', [ExcelController::class, 'expenses']);
        Route::post('/mulai', [ProjectController::class, 'start']);
        Route::post('/selesai', [ProjectController::class, 'complete']);
        Route::post('/pengajuan', [ApprovalController::class, 'store']);
        Route::patch('/manajer', [ProjectController::class, 'changeManager']);
        Route::patch('/repo', [ProjectController::class, 'linkRepo']);
        Route::post('/feedback', [FeedbackController::class, 'store'])->middleware('throttle:kirim');
        Route::patch('/feedback/{feedback}', [FeedbackController::class, 'answer']);
        Route::post('/tim', [MemberController::class, 'store']);
        Route::patch('/tim/{member}', [MemberController::class, 'update']);
        Route::delete('/tim/{member}', [MemberController::class, 'destroy']);
        Route::post('/dokumen', [DocumentController::class, 'store'])->middleware('throttle:kirim');
        Route::get('/dokumen/{document}', [DocumentController::class, 'show']);
        Route::delete('/dokumen/{document}', [DocumentController::class, 'destroy']);
    });
});
