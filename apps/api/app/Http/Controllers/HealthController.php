<?php

namespace App\Http\Controllers;

use App\Services\GameConfig;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Throwable;

class HealthController
{
    public function __invoke(GameConfig $config): JsonResponse
    {
        try {
            DB::select('select 1');
            $db = 'ok';
        } catch (Throwable) {
            $db = 'error';
        }

        return response()->json([
            'status' => $db === 'ok' ? 'ok' : 'degraded',
            'service' => 'api',
            'db' => $db,
            'configVersion' => $config->version(),
            'configHash' => $config->hash,
        ], $db === 'ok' ? 200 : 503);
    }
}
