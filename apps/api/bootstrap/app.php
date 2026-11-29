<?php

use App\Http\Middleware\AuthenticateAdmin;
use App\Http\Middleware\AuthenticatePlayer;
use App\Http\Middleware\AuthenticateService;
use App\Http\Middleware\RequireJsonMutation;
use App\Services\GameConflict;
use App\Services\GameValidation;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // The container is only reachable through the hosting ingress, which sets X-Forwarded-*.
        $middleware->trustProxies(at: '*');
        $middleware->api(append: [RequireJsonMutation::class]);
        // Our own session cookies carry random tokens; Laravel's cookie encryption is not needed for them.
        $middleware->encryptCookies(except: ['cr_player', 'cr_admin']);
        $middleware->alias([
            'player' => AuthenticatePlayer::class,
            'admin' => AuthenticateAdmin::class,
            'service' => AuthenticateService::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->render(fn (GameConflict $e) => response()->json(['message' => $e->getMessage()], 409));
        $exceptions->render(fn (GameValidation $e) => response()->json(['message' => $e->getMessage()], 422));
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
