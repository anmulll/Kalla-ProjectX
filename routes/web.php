<?php

use App\Http\Controllers\AccountController;
use App\Http\Controllers\ApprovalController;
use App\Http\Controllers\BudgetController;
use App\Http\Controllers\CalendarController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\DemoController;
use App\Http\Controllers\DocumentController;
use App\Http\Controllers\ExcelController;
use App\Http\Controllers\FeedbackController;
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
use App\Http\Controllers\TaskController;
use App\Http\Controllers\TaskDocumentController;
use App\Http\Controllers\TaskFileController;
use App\Http\Controllers\TaskNoteController;
use App\Http\Controllers\TemplateController;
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

    Route::get('/', DashboardController::class);
    Route::get('/kinerja', KpiController::class);
    Route::get('/proyek', [ProjectController::class, 'index']);
    Route::post('/proyek', [ProjectController::class, 'store']);
    Route::get('/proyek/template', [TemplateController::class, 'index']);
    Route::delete('/proyek/template/{template}', [TemplateController::class, 'destroy']);
    Route::get('/proyek/ekspor', [ExcelController::class, 'projects']);
    Route::get('/cari', SearchController::class);
    Route::get('/tugas', [TaskController::class, 'index']);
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

    // scopeBindings: tugas, anggota, dan dokumen harus milik proyek di alamatnya.
    Route::prefix('/proyek/{project}')->scopeBindings()->group(function () {
        // Tanpa bagian: ringkasan proyek. Dengan bagian: halaman detailnya.
        Route::get('/{section?}', [ProjectController::class, 'show'])->whereIn('section', ['timeline', 'tugas', 'meeting', 'tim', 'anggaran', 'risiko', 'dokumen', 'feedback', 'riwayat']);
        Route::get('/laporan', [ReportController::class, 'project']);
        Route::get('/meeting/{event}', [MeetingController::class, 'show']);
        Route::patch('/meeting/{event}/notulen', [MeetingController::class, 'minutes']);
        Route::put('/anggaran', [BudgetController::class, 'plan']);
        Route::post('/pengeluaran', [BudgetController::class, 'store']);
        Route::patch('/pengeluaran/{expense}', [BudgetController::class, 'update']);
        Route::delete('/pengeluaran/{expense}', [BudgetController::class, 'destroy']);
        Route::post('/risiko', [RiskController::class, 'store']);
        Route::patch('/risiko/{risk}', [RiskController::class, 'update']);
        Route::delete('/risiko/{risk}', [RiskController::class, 'destroy']);
        Route::post('/template', [TemplateController::class, 'store']);
        Route::post('/pakai-template', [TemplateController::class, 'apply']);
        Route::get('/ekspor', [ExcelController::class, 'project']);
        Route::get('/impor/{kind}', [ExcelController::class, 'blank'])->whereIn('kind', ['tugas', 'pengeluaran']);
        Route::post('/impor/tugas', [ExcelController::class, 'tasks']);
        Route::post('/impor/pengeluaran', [ExcelController::class, 'expenses']);
        Route::post('/mulai', [ProjectController::class, 'start']);
        Route::post('/selesai', [ProjectController::class, 'complete']);
        Route::post('/pengajuan', [ApprovalController::class, 'store']);
        Route::post('/ajukan-ulang', [ProjectController::class, 'resubmit']);
        Route::patch('/manajer', [ProjectController::class, 'changeManager']);
        Route::patch('/repo', [ProjectController::class, 'linkRepo']);
        Route::post('/feedback', [FeedbackController::class, 'store']);
        Route::patch('/feedback/{feedback}', [FeedbackController::class, 'answer']);
        Route::post('/tugas', [TaskController::class, 'store']);
        Route::get('/tugas/{task}', [TaskController::class, 'show']);
        Route::put('/tugas/{task}', [TaskController::class, 'update']);
        Route::delete('/tugas/{task}', [TaskController::class, 'destroy']);
        Route::patch('/tugas/{task}/status', [TaskController::class, 'status']);
        Route::post('/tugas/{task}/terima', [TaskController::class, 'check']);
        Route::post('/tugas/{task}/kembalikan', [TaskController::class, 'sendBack']);
        Route::post('/tugas/{task}/catatan', TaskNoteController::class);
        Route::post('/tugas/{task}/bukti', [TaskFileController::class, 'store']);
        Route::get('/tugas/{task}/bukti/{file}', [TaskFileController::class, 'show']);
        Route::delete('/tugas/{task}/bukti/{file}', [TaskFileController::class, 'destroy']);
        Route::post('/tugas/{task}/dokumen', [TaskDocumentController::class, 'store']);
        Route::delete('/tugas/{task}/dokumen/{document}', [TaskDocumentController::class, 'destroy']);
        Route::post('/tim', [MemberController::class, 'store']);
        Route::patch('/tim/{member}', [MemberController::class, 'update']);
        Route::delete('/tim/{member}', [MemberController::class, 'destroy']);
        Route::post('/dokumen', [DocumentController::class, 'store']);
        Route::get('/dokumen/{document}', [DocumentController::class, 'show']);
        Route::delete('/dokumen/{document}', [DocumentController::class, 'destroy']);
    });
});
