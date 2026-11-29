<?php

namespace App\Http\Middleware;

use App\Models\AdminSession;
use App\Services\SessionTokens;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class AuthenticateAdmin
{
    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->cookie(SessionTokens::ADMIN_COOKIE);
        $valid = is_string($token) && $token !== '' && AdminSession::query()
            ->where('token_hash', SessionTokens::hash($token))
            ->where('expires_at', '>', now())
            ->exists();

        return $valid ? $next($request) : response()->json(['message' => 'Admin-Anmeldung nötig.'], 401);
    }
}
