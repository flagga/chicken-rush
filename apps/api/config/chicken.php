<?php

return [
    // Separate from player logins. The container generates one on first start if unset (see entrypoint).
    'admin_password' => env('ADMIN_PASSWORD'),
    'admin_session_minutes' => 12 * 60,
    'player_session_minutes' => 30 * 24 * 60,
    // Lets the admin create fake test players with random questionnaires (local testing only).
    'allow_demo_data' => (bool) env('ALLOW_DEMO_DATA', false),
    // Shared with the game server: signs race tickets and authenticates the internal APIs in both directions.
    'service_secret' => env('GAME_SERVICE_SECRET'),
    'game_internal_url' => env('GAME_INTERNAL_URL', 'http://127.0.0.1:2567'),
    'race_level' => env('RACE_LEVEL', 'test-track'),
    'ticket_minutes' => 120,
];
