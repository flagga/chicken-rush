<?php

namespace App\Services;

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Cookie;

/** Random bearer tokens in HttpOnly cookies; only their SHA-256 is stored. */
final class SessionTokens
{
    public const PLAYER_COOKIE = 'cr_player';

    public const ADMIN_COOKIE = 'cr_admin';

    public static function generate(): string
    {
        return bin2hex(random_bytes(32));
    }

    public static function hash(string $token): string
    {
        return hash('sha256', $token);
    }

    public static function cookie(Request $request, string $name, string $token, int $minutes): Cookie
    {
        return cookie($name, $token, $minutes, '/', null, $request->isSecure(), true, false, 'lax');
    }

    public static function forget(string $name): Cookie
    {
        return cookie()->forget($name, '/');
    }
}
