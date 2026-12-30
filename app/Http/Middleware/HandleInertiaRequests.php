<?php

namespace App\Http\Middleware;

use App\Enums\ProjectStatus;
use App\Enums\TaskStatus;
use App\Models\Approval;
use App\Models\Notice;
use App\Models\Project;
use App\Models\User;
use App\Support\DemoData;
use App\Support\Reminders;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    public function share(Request $request): array
    {
        // Riwayat halaman di browser dienkripsi dan kuncinya dibuang di halaman masuk. Browser hanya bisa di HTTPS atau localhost.
        Inertia::encryptHistory($request->secure() || in_array($request->getHost(), ['localhost', '127.0.0.1', '[::1]'], true));

        // Akun nonaktif diperlakukan seperti tamu, juga di halaman error di luar rute yang mengeluarkannya.
        $user = $request->user()?->disabled_at ? null : $request->user();
        if ($user) {
            Reminders::run($user);
        }

        return [
            ...parent::share($request),
            'demo' => config('projectx.demo'),
            'today' => today()->toDateString(),
            // Dibaca sebelum isi halaman, supaya perubahan di tengahnya tetap memicu muat ulang.
            'pulse' => $user ? TrackChanges::pulse($user) : null,
            'message' => fn () => $request->session()->get('message'),
            'workspace' => fn () => DB::table('settings')->where('key', 'workspace')->value('value') ?? 'Departemen ICT',
            // 1: Senin, 0: Minggu.
            'weekStart' => fn () => (int) (DB::table('settings')->where('key', 'week_start')->value('value') ?? 1),
            // Tanggal => nama libur nasional, untuk kalender dan linimasa.
            'holidays' => Inertia::once(fn () => config('holidays')),
            // Proyek berjalan yang boleh dilihat: daftar di menu samping dan warna penandanya.
            'running' => fn () => $user ? Project::visibleTo($user)->where('status', ProjectStatus::Berjalan)->withCount([
                'tasks',
                'tasks as done_count' => fn ($q) => $q->where('status', TaskStatus::Selesai),
                'tasks as late_count' => fn ($q) => $q->where('status', '!=', TaskStatus::Selesai)->where('planned_due_date', '<', today()),
            ])->orderBy('name')->get()->map(fn (Project $p) => [
                'id' => $p->id, 'name' => $p->name, 'color' => $p->colour(), 'tasks' => $p->tasks_count, 'done' => $p->done_count, 'late' => $p->late_count, 'end' => $p->end_date->toDateString(),
            ]) : [],
            // Alamat dan isian untuk mengurungkan perubahan yang baru disimpan.
            'undo' => fn () => $request->session()->get('undo'),
            'proof' => fn () => $request->session()->get('proof'),
            // Akun contoh untuk masuk cepat, akun alur demo lebih dulu. Kosong di luar mode demo.
            // Dikirim sekali saja, tidak ikut setiap penyegaran otomatis.
            'accounts' => Inertia::once(fn () => config('projectx.demo')
                ? User::active()->with('unit')->whereIn('email', DemoData::emails())->orderBy('unit_id')->orderBy('id')->get()
                    ->sortBy(fn (User $u) => ($i = array_search($u->email, DemoData::QUICK_LOGIN, true)) === false ? 99 : $i)->values()
                    ->map(fn (User $u) => [
                        'email' => $u->email, 'name' => $u->name, 'role' => $u->role->label(), 'unit' => $u->unit?->name,
                        'story' => in_array($u->email, DemoData::QUICK_LOGIN, true),
                    ])
                : []),
            'user' => $user ? [
                'id' => $user->id,
                'name' => $user->name,
                'role' => $user->role->value,
                'roleLabel' => $user->role->label(),
                'unit' => $user->unit?->name,
                'canPropose' => $user->can('create', Project::class),
                'managesAccounts' => $user->can('kelola-akun'),
                // Pengajuan yang menunggu keputusan pengguna ini.
                'toDecide' => Approval::countFor($user),
                'unread' => Notice::where('user_id', $user->id)->whereNull('read_at')->count(),
            ] : null,
        ];
    }
}
