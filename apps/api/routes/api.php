<?php

use App\Http\Controllers\Admin\AdminController;
use App\Http\Controllers\HealthController;
use App\Http\Controllers\LoadoutController;
use App\Http\Controllers\PlayerController;
use App\Http\Controllers\QuizController;
use Illuminate\Support\Facades\Route;

Route::get('/health', HealthController::class);
Route::get('/event', [PlayerController::class, 'event']);
Route::get('/roster', [PlayerController::class, 'roster']);
Route::post('/session/claim', [PlayerController::class, 'claim'])->middleware('throttle:20,1');

Route::middleware('player')->group(function () {
    Route::get('/me', [PlayerController::class, 'me']);
    Route::get('/questionnaire', [PlayerController::class, 'questionnaire']);
    Route::post('/questionnaire', [PlayerController::class, 'submitQuestionnaire']);
    Route::get('/quiz', [QuizController::class, 'rounds']);
    Route::post('/quiz/questions/{question}/submit', [QuizController::class, 'submit'])->whereNumber('question');
    Route::get('/leaderboard/quiz', [QuizController::class, 'leaderboard']);
    Route::get('/loadout', [LoadoutController::class, 'show']);
    Route::post('/shop/buy', [LoadoutController::class, 'buy']);
    Route::post('/shop/sell', [LoadoutController::class, 'sell']);
    Route::put('/equipment/{slot}', [LoadoutController::class, 'equip'])->whereIn('slot', ['head', 'body', 'shoes', 'accessory']);
    Route::post('/training/{attribute}/upgrade', [LoadoutController::class, 'upgrade'])->whereAlpha('attribute');
    Route::post('/training/{attribute}/refund', [LoadoutController::class, 'refund'])->whereAlpha('attribute');
    Route::put('/chicken', [LoadoutController::class, 'profile']);
});

Route::prefix('admin')->group(function () {
    Route::post('/login', [AdminController::class, 'login'])->middleware('throttle:5,1');
    Route::post('/logout', [AdminController::class, 'logout']);
    Route::middleware('admin')->group(function () {
        Route::get('/overview', [AdminController::class, 'overview']);
        Route::put('/schedule', [AdminController::class, 'schedule']);
        Route::post('/event/{action}', [AdminController::class, 'transition'])->whereIn('action', ['open', 'start-quiz', 'pause', 'resume']);
        Route::put('/rounds/{index}', [AdminController::class, 'roundOverride'])->whereNumber('index');
        Route::post('/players', [AdminController::class, 'importPlayers']);
        Route::delete('/players/{player}', [AdminController::class, 'deletePlayer'])->whereNumber('player');
        Route::post('/players/{player}/reset-session', [AdminController::class, 'resetSession'])->whereNumber('player');
        Route::put('/questions', [AdminController::class, 'updateQuestions']);
        Route::post('/demo-players', [AdminController::class, 'demoPlayers']);
    });
});
