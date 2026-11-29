<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Internal API for the game server: shared secret (Caddy additionally blocks /api/internal from outside). */
class AuthenticateService
{
    public function handle(Request $request, Closure $next): Response
    {
        $secret = (string) config('chicken.service_secret');
        $given = (string) $request->bearerToken();
        if ($secret === '' || ! hash_equals($secret, $given)) {
            return response()->json(['message' => 'unauthorized'], 401);
        }

        return $next($request);
    }
}
