<?php

namespace App\Http\Controllers;

use App\Models\Event;
use App\Models\Race;
use App\Services\EventSetup;
use App\Services\GameValidation;
use App\Services\RaceService;
use App\Services\RaceTickets;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RaceController
{
    public function __construct(private readonly RaceService $races, private readonly EventSetup $events) {}

    public function lobby(Request $request): JsonResponse
    {
        $player = $request->attributes->get('player');

        return response()->json($this->races->lobby() + ['ready' => $player->refresh()->ready_at !== null]);
    }

    public function ready(Request $request): JsonResponse
    {
        $d = $request->validate(['ready' => ['required', 'boolean']]);
        $player = $request->attributes->get('player');
        $this->races->setReady($player, $d['ready']);

        return $this->lobby($request);
    }

    /** The race the player can join right now (as participant or spectator). */
    public function current(Request $request): JsonResponse
    {
        $race = $this->races->activeRace();
        $player = $request->attributes->get('player');
        // A running fun race when the event race is not running.
        if ((! $race || $race->status !== Race::RUNNING) && ($fun = $this->races->funRace()) && $fun->status === Race::RUNNING) {
            $race = $fun;
        }
        if (! $race || $race->status !== Race::RUNNING) {
            return response()->json(['race' => $race ? ['status' => $race->status] : null]);
        }
        $participant = $race->entries()->where('player_id', $player->id)->exists();

        return response()->json([
            'race' => ['id' => $race->gameId(), 'status' => $race->status, 'levelId' => $race->level_id],
            'participant' => $participant,
            'ticket' => RaceTickets::forPlayer($race->gameId(), $player->id, $player->name, spectator: ! $participant),
        ]);
    }

    /** The open fun race (sign-up or running) and whether this player joined. */
    public function fun(Request $request): JsonResponse
    {
        return response()->json(['fun' => $this->races->funInfo($request->attributes->get('player'))]);
    }

    public function joinFun(Request $request): JsonResponse
    {
        $d = $request->validate(['join' => ['required', 'boolean']]);
        $this->races->joinFun($request->attributes->get('player'), $d['join']);

        return $this->fun($request);
    }

    /** Published results (players see them only after the admin checked them). */
    public function results(): JsonResponse
    {
        $event = $this->events->current();
        $race = Race::query()->where('event_id', $event->id)->where('kind', 'event')->where('status', Race::FINISHED)->latest('id')->first();
        if ($event->state !== Event::PUBLISHED || ! $race) {
            return response()->json(['published' => false]);
        }

        return response()->json(['published' => true, 'results' => array_map(fn ($r) => array_diff_key($r, ['playerId' => true]), $this->races->results($race))]);
    }

    /** The stall chronicle: awards and the player's own page, once the results are published. */
    public function chronicle(Request $request, \App\Services\ChronicleService $chronicle): JsonResponse
    {
        $event = $this->events->current();
        if ($event->state !== Event::PUBLISHED) {
            return response()->json(['published' => false]);
        }
        $race = Race::query()->where('event_id', $event->id)->where('kind', 'event')->where('status', Race::FINISHED)->latest('id')->first();

        return response()->json(['published' => true] + $chronicle->build($event, $request->attributes->get('player'), $race));
    }

    public function ingest(Request $request, int $race): JsonResponse
    {
        $d = $request->validate([
            'standings' => ['required', 'array', 'max:100'],
            'standings.*.id' => ['required', 'string', 'regex:/^p\d+$/'],
            'standings.*.rank' => ['required', 'integer', 'min:1'],
            'standings.*.status' => ['required', 'in:finished,dnf,racing'],
            'standings.*.finishMs' => ['nullable', 'numeric', 'min:0'],
            'standings.*.checkpoint' => ['required', 'integer', 'min:0'],
            'standings.*.progress' => ['required', 'integer', 'min:0'],
            'standings.*.deaths' => ['required', 'integer', 'min:0'],
            'standings.*.hitsDealt' => ['required', 'integer', 'min:0'],
            'standings.*.hitsTaken' => ['required', 'integer', 'min:0'],
        ]);
        $model = Race::query()->find($race) ?? throw new GameValidation('Unbekanntes Rennen.');
        $this->races->ingestResults($model, $d['standings']);

        return response()->json(['ok' => true]);
    }
}
