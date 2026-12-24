<?php

namespace App\Http\Controllers;

use App\Models\Notice;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class NoticeController extends Controller
{
    public function index(Request $request): Response
    {
        return Inertia::render('notices', [
            // shortcut: hanya 100 terbaru, tambah halaman berikutnya bila ada yang perlu mencari lebih jauh.
            'notices' => Notice::where('user_id', $request->user()->id)->with('project')->latest()->latest('id')->limit(100)->get()
                ->map(fn (Notice $n) => [
                    'id' => $n->id, 'kind' => $n->kind, 'title' => $n->title, 'body' => $n->body,
                    'project' => $n->project && $request->user()->can('view', $n->project) ? $n->project->name : null,
                    'at' => $n->created_at->format('Y-m-d H:i'), 'read' => (bool) $n->read_at,
                ]),
        ]);
    }

    /** Menandai terbaca lalu membuka halamannya. */
    public function open(Request $request, Notice $notice): RedirectResponse
    {
        abort_unless($notice->user_id === $request->user()->id, 404);
        if (! $notice->read_at) {
            $notice->update(['read_at' => now()]);
        }

        return redirect($notice->url);
    }

    public function readAll(Request $request): RedirectResponse
    {
        Notice::where('user_id', $request->user()->id)->whereNull('read_at')->update(['read_at' => now()]);

        return back()->with('message', 'Semua notifikasi ditandai sudah dibaca.');
    }
}
