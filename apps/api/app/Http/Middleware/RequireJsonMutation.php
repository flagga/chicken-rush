<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * CSRF defence for cookie-authenticated JSON APIs: browsers cannot send `application/json` or custom headers
 * cross-site without a CORS preflight (which we never allow), and our cookies are SameSite=Lax on top.
 */
class RequireJsonMutation
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! in_array($request->method(), ['GET', 'HEAD', 'OPTIONS'], true)) {
            $json = str_starts_with((string) $request->headers->get('Content-Type'), 'application/json');
            if (! $json && $request->headers->get('X-Requested-With') !== 'XMLHttpRequest') {
                return response()->json(['message' => 'JSON request required.'], 415);
            }
        }

        return $next($request);
    }
}
