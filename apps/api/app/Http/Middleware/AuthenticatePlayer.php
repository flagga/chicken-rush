<?php

namespace App\Http\Middleware;

use App\Models\PlayerSession;
use App\Services\SessionTokens;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Resolves the player from the session cookie. Never trusts a client-supplied player id.
 * With the `optional` parameter (`player:optional`) a missing session is not an error: the request goes on without a player.
 */
class AuthenticatePlayer
{
    public function handle(Request $request, Closure $next, ?string $mode = null): Response
    {
        $token = $request->cookie(SessionTokens::PLAYER_COOKIE);
        $session = is_string($token) && $token !== ''
            ? PlayerSession::query()->with('player')->where('token_hash', SessionTokens::hash($token))->whereNull('revoked_at')->first()
            : null;
        if (! $session || ! $session->player) {
            if ($mode === 'optional') {
                return $next($request);
            }

            return response()->json(['message' => 'Nicht angemeldet.'], 401);
        }
        if (! $session->last_seen_at || $session->last_seen_at->diffInMinutes(now()) >= 5) {
            $session->update(['last_seen_at' => now()]);
        }
        $request->attributes->set('player', $session->player);

        return $next($request);
    }
}
