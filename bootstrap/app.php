<?php

use App\Http\Middleware\HandleInertiaRequests;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Mengganti kata sandi mengeluarkan perangkat lain yang memakai akun yang sama.
        $middleware->authenticateSessions();
        $middleware->web(append: [HandleInertiaRequests::class]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
        $exceptions->respond(function (Response $response, Throwable $e, Request $request) {
            $status = $response->getStatusCode();
            if ($status === 419) {
                return back()->with('message', 'Halaman terlalu lama dibuka. Silakan ulangi.');
            }
            // Galat 500 saat pengembangan tetap menampilkan rinciannya.
            $handled = in_array($status, [403, 404, 503], true) || ($status === 500 && ! config('app.debug'));

            return $handled && ! $request->expectsJson()
                ? Inertia::render('error', ['status' => $status])->toResponse($request)->setStatusCode($status)
                : $response;
        });
    })->create();
