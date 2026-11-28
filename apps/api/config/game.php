<?php

// Shared game data lives in the monorepo (packages/protocol, levels); the Docker image mirrors that layout.
return [
    'config_path' => env('GAME_CONFIG_PATH', base_path('../../packages/protocol/data/game-config.json')),
    'config_schema_path' => env('GAME_CONFIG_SCHEMA_PATH', base_path('../../packages/protocol/schema/game-config.schema.json')),
];
