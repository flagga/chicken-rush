<?php

use App\Http\Controllers\Admin\AdminController;
use App\Http\Controllers\HealthController;
use App\Http\Controllers\LoadoutController;
use App\Http\Controllers\PlayerController;
use App\Http\Controllers\QuizController;
use App\Http\Controllers\RaceController;
use Illuminate\Support\Facades\Route;

Route::get('/health', HealthController::class);
Route::get('/event', [PlayerController::class, 'event']);
Route::get('/roster', [PlayerController::class, 'roster']);
Route::get('/session', [PlayerController::class, 'session'])->middleware('player:optional');
Route::post('/session/claim', [PlayerController::class, 'claim'])->middleware('throttle:claim');

Route::middleware('player')->group(function () {
    Route::get('/me', [PlayerController::class, 'me']);
    Route::get('/coop', [PlayerController::class, 'coop']);
    Route::post('/me/seen', [PlayerController::class, 'seen']);
    Route::get('/questionnaire', [PlayerController::class, 'questionnaire']);
    Route::post('/questionnaire', [PlayerController::class, 'submitQuestionnaire']);
    Route::get('/quiz', [QuizController::class, 'rounds']);
    Route::post('/quiz/questions/{question}/submit', [QuizController::class, 'submit'])->whereNumber('question');
    Route::get('/leaderboard/quiz', [QuizController::class, 'leaderboard']);
    Route::get('/loadout', [LoadoutController::class, 'show']);
    Route::post('/shop/buy', [LoadoutController::class, 'buy']);
    Route::post('/shop/sell', [LoadoutController::class, 'sell']);
    Route::put('/equipment/{slot}', [LoadoutController::class, 'equip'])->whereIn('slot', ['head', 'tail', 'legs', 'glasses']);
    Route::post('/training/{attribute}/upgrade', [LoadoutController::class, 'upgrade'])->whereAlpha('attribute');
    Route::post('/training/{attribute}/refund', [LoadoutController::class, 'refund'])->whereAlpha('attribute');
    Route::put('/chicken', [LoadoutController::class, 'profile']);
    Route::get('/lobby', [RaceController::class, 'lobby']);
    Route::get('/fun-race', [RaceController::class, 'fun']);
    Route::post('/fun-race', [RaceController::class, 'joinFun']);
    Route::put('/lobby/ready', [RaceController::class, 'ready']);
    Route::get('/race/current', [RaceController::class, 'current']);
    Route::get('/results', [RaceController::class, 'results']);
    Route::get('/chronicle', [RaceController::class, 'chronicle']);
});

// Game server → Laravel (private network; Caddy blocks this path from outside).
// Same race id format as tickets and the game server: race-{id}.
Route::post('/internal/races/race-{race}/results', [RaceController::class, 'ingest'])->middleware('service')->whereNumber('race');

Route::prefix('admin')->group(function () {
    Route::post('/login', [AdminController::class, 'login'])->middleware('throttle:admin-login');
    Route::post('/logout', [AdminController::class, 'logout']);
    Route::middleware('admin')->group(function () {
        Route::get('/overview', [AdminController::class, 'overview']);
        Route::get('/backup', [AdminController::class, 'backup']);
        Route::put('/schedule', [AdminController::class, 'schedule']);
        Route::post('/event/reset', [AdminController::class, 'resetEvent']);
        Route::post('/event/{action}', [AdminController::class, 'transition'])->whereIn('action', ['open', 'start-quiz', 'open-lobby', 'pause', 'resume']);
        Route::post('/race/{action}', [AdminController::class, 'race'])->whereIn('action', ['start', 'abort', 'restart', 'back-to-lobby', 'publish', 'discard']);
        Route::get('/race/ticket', [AdminController::class, 'raceTicket']);
        Route::put('/rounds/{index}', [AdminController::class, 'roundOverride'])->whereNumber('index');
        Route::post('/players', [AdminController::class, 'importPlayers']);
        Route::delete('/players/{player}', [AdminController::class, 'deletePlayer'])->whereNumber('player');
        Route::post('/players/{player}/reset-session', [AdminController::class, 'resetSession'])->whereNumber('player');
        Route::get('/players/{player}', [AdminController::class, 'player'])->whereNumber('player');
        Route::put('/players/{player}', [AdminController::class, 'updatePlayer'])->whereNumber('player');
        Route::post('/players/{player}/reset-build', [AdminController::class, 'resetBuild'])->whereNumber('player');
        Route::post('/fun-race/{action}', [AdminController::class, 'funRace'])->whereIn('action', ['open', 'start', 'cancel']);
        Route::put('/questions', [AdminController::class, 'updateQuestions']);
        Route::post('/demo-players', [AdminController::class, 'demoPlayers']);
    });
});
