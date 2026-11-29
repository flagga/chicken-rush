<?php

namespace App\Http\Controllers;

use App\Models\Question;
use App\Services\EventSetup;
use App\Services\GameValidation;
use App\Services\QuizService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class QuizController
{
    public function __construct(private readonly EventSetup $events, private readonly QuizService $quiz) {}

    public function rounds(Request $request): JsonResponse
    {
        return response()->json(['rounds' => $this->quiz->roundsFor($this->events->current(), $request->attributes->get('player'))]);
    }

    public function submit(Request $request, int $question): JsonResponse
    {
        $data = $request->validate([
            'guesses' => ['required', 'array'],
            'guesses.*.assignmentId' => ['required', 'integer'],
            'guesses.*.optionId' => ['required', 'integer'],
        ]);
        $event = $this->events->current();
        $model = Question::query()->where('event_id', $event->id)->find($question);
        if (! $model) {
            throw new GameValidation('Unbekannte Frage.');
        }
        $guesses = [];
        foreach ($data['guesses'] as $g) {
            $guesses[(int) $g['assignmentId']] = (int) $g['optionId'];
        }
        if (count($guesses) !== count($data['guesses'])) {
            throw new GameValidation('Jede Person nur einmal tippen.');
        }

        return response()->json($this->quiz->submit($event, $request->attributes->get('player'), $model, $guesses));
    }

    public function leaderboard(Request $request): JsonResponse
    {
        $me = $request->attributes->get('player')->id;

        return response()->json([
            'entries' => array_map(
                fn ($e) => array_diff_key($e, ['playerId' => true]) + ['me' => $e['playerId'] === $me],
                $this->quiz->leaderboard($this->events->current()),
            ),
        ]);
    }
}
