<?php

namespace Tests\Unit;

use App\Services\GameConfig;
use RuntimeException;
use Tests\TestCase;

class GameConfigTest extends TestCase
{
    private function tempConfig(callable $mutate): string
    {
        $data = json_decode(file_get_contents(config('game.config_path')), true);
        $mutate($data);
        $path = tempnam(sys_get_temp_dir(), 'cfg');
        file_put_contents($path, json_encode($data));

        return $path;
    }

    public function test_shared_config_is_valid(): void
    {
        $config = GameConfig::load(config('game.config_path'), config('game.config_schema_path'));

        $this->assertSame(100, $config->data['economy']['rewardPerCorrectGuess']);
        $this->assertCount(12, $config->data['equipment']);
        $this->assertSame(64, strlen($config->hash));
    }

    public function test_rejects_non_integer_price(): void
    {
        $path = $this->tempConfig(function (array &$d) {
            $d['equipment'][0]['price'] = 10.5;
        });

        $this->expectException(RuntimeException::class);
        GameConfig::load($path, config('game.config_schema_path'));
    }

    public function test_rejects_unknown_keys(): void
    {
        $path = $this->tempConfig(function (array &$d) {
            $d['economy']['bonus'] = 1;
        });

        $this->expectException(RuntimeException::class);
        GameConfig::load($path, config('game.config_schema_path'));
    }
}
