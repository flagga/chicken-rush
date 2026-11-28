<?php

namespace App\Providers;

use App\Services\GameConfig;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(GameConfig::class, fn () => GameConfig::load(
            config('game.config_path'),
            config('game.config_schema_path'),
        ));
    }

    public function boot(): void
    {
        //
    }
}
