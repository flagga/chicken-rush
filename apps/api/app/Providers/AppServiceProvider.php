<?php

namespace App\Providers;

use App\Services\GameConfig;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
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
        // Separate buckets per purpose: the whole office shares one IP, so claims must allow a crowd,
        // while admin password guesses stay tightly limited.
        RateLimiter::for('claim', fn (Request $request) => Limit::perMinute(120)->by('claim:'.$request->ip()));
        RateLimiter::for('admin-login', fn (Request $request) => Limit::perMinute(10)->by('admin-login:'.$request->ip()));
    }
}
