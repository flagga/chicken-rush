<?php

namespace Tests\Feature;

use Tests\TestCase;

class HealthTest extends TestCase
{
    public function test_health_reports_db_and_config_hash(): void
    {
        $expected = hash_file('sha256', config('game.config_path'));

        $this->getJson('/api/health')
            ->assertOk()
            ->assertJson(['status' => 'ok', 'db' => 'ok', 'configHash' => $expected])
            ->assertJsonStructure(['configVersion']);
    }

    public function test_laravel_liveness_route(): void
    {
        $this->get('/up')->assertOk();
    }
}
