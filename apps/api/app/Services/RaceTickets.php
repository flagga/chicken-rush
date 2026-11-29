<?php

namespace App\Services;

use RuntimeException;

/**
 * Join tickets in the game server's format: base64url(JSON claims) "." base64url(HMAC-SHA256(body, secret)).
 * See apps/game-server/src/tickets.ts; both sides share GAME_SERVICE_SECRET.
 */
final class RaceTickets
{
    public static function sign(array $claims): string
    {
        $secret = (string) config('chicken.service_secret');
        if ($secret === '') {
            throw new RuntimeException('GAME_SERVICE_SECRET is not configured.');
        }
        $body = self::b64(json_encode($claims, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));

        return $body.'.'.self::b64(hash_hmac('sha256', $body, $secret, true));
    }

    public static function forPlayer(string $raceId, int $playerId, string $name, bool $spectator = false): string
    {
        return self::sign([
            'v' => 1,
            'pid' => "p{$playerId}",
            'name' => mb_substr($name, 0, 30),
            'race' => $raceId,
            'exp' => now()->addMinutes(config('chicken.ticket_minutes'))->getTimestamp(),
            'admin' => false,
            'spectator' => $spectator,
        ]);
    }

    public static function forAdmin(string $raceId): string
    {
        return self::sign(['v' => 1, 'pid' => 'admin', 'name' => 'Admin', 'race' => $raceId, 'exp' => now()->addMinutes(config('chicken.ticket_minutes'))->getTimestamp(), 'admin' => true, 'spectator' => true]);
    }

    private static function b64(string $raw): string
    {
        return rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');
    }
}
