<?php

namespace App\Http\Controllers;

use App\Enums\Role;
use App\Support\DemoData;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class DemoController extends Controller
{
    public function reset(Request $request): RedirectResponse
    {
        abort_unless(config('projectx.demo'), 404);
        abort_unless($request->user()->role === Role::KepalaIct, 403);
        DemoData::reset();

        return redirect('/')->with('message', 'Data contoh dikembalikan ke kondisi awal.');
    }
}
