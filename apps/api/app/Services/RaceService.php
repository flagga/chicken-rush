<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\Event;
use App\Models\Player;
use App\Models\Race;
use App\Models\RaceEntry;
use App\Models\RaceResult;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Lobby → race → results (ARCHITECTURE.md §5 and race protocol). The start freezes every participating build
 * into an immutable snapshot, hands it to the game server and only then lets clients in.
 */
final class RaceService
{
    public function __construct(
        private readonly EventSetup $events,
        private readonly ShopService $shop,
        private readonly GameConfig $config,
    ) {}

    public function openLobby(): void
    {
        $event = $this->events->current();
        if ($event->state !== Event::QUIZ) {
            throw new GameConflict('Die Lobby kann nur während des Quiz geöffnet werden.');
        }
        $event->update(['state' => Event::LOBBY]);
    }

    /** Ready locks quiz, shop, equipment and look for this player; unready unlocks until the start. */
    public function setReady(Player $player, bool $ready): void
    {
        DB::transaction(function () use ($player, $ready) {
            $event = $this->events->current()->refresh();
            if ($event->state !== Event::LOBBY) {
                throw new GameConflict($ready ? 'Die Lobby ist noch nicht offen.' : 'Das Rennen hat bereits begonnen.');
            }
            $player->refresh()->update(['ready_at' => $ready ? now() : null]);
        });
    }

    /** @return array<string, mixed> */
    public function lobby(): array
    {
        $event = $this->events->current();
        $players = $event->players()->whereNotNull('claimed_at')->orderBy('name')->get(['id', 'name', 'ready_at']);

        return [
            'state' => $event->state,
            'racePlannedAt' => $event->race_planned_at?->toIso8601String(),
            'players' => $players->map(fn ($p) => ['name' => $p->name, 'ready' => $p->ready_at !== null])->values(),
            'readyCount' => $players->whereNotNull('ready_at')->count(),
        ];
    }

    /** The event's race (fun races are separate, see funRace). */
    public function activeRace(): ?Race
    {
        return Race::query()->where('event_id', $this->events->current()->id)->where('kind', Race::EVENT)->latest('id')->first();
    }

    /** The current fun race (open for sign-up or running), if any. */
    public function funRace(): ?Race
    {
        return Race::query()->where('event_id', $this->events->current()->id)->where('kind', Race::FUN)
            ->whereIn('status', [Race::SIGNUP, Race::PENDING, Race::RUNNING])->latest('id')->first();
    }

    /** The last fun race (also finished ones), for the admin's result list. */
    public function lastFunRace(): ?Race
    {
        return Race::query()->where('event_id', $this->events->current()->id)->where('kind', Race::FUN)->latest('id')->first();
    }

    /** Admin opens a fun race on any level: everybody signed in may join until the admin starts it. */
    public function openFun(string $levelId): Race
    {
        return DB::transaction(function () use ($levelId) {
            $event = $this->events->current()->refresh();
            if ($event->state === Event::RACING) {
                throw new GameConflict('Während des Event-Rennens geht kein Spaßrennen.');
            }
            if ($this->funRace()) {
                throw new GameConflict('Es gibt schon ein offenes Spaßrennen.');
            }

            return Race::create([
                'event_id' => $event->id,
                'kind' => Race::FUN,
                'status' => Race::SIGNUP,
                'level_id' => $levelId,
                'config_version' => $this->config->version(),
                'config_hash' => $this->config->hash,
            ]);
        });
    }

    public function joinFun(Player $player, bool $join): void
    {
        DB::transaction(function () use ($player, $join) {
            $race = $this->funRace();
            if (! $race || $race->status !== Race::SIGNUP) {
                throw new GameConflict('Gerade ist kein Spaßrennen offen.');
            }
            $entry = $race->entries()->where('player_id', $player->id);
            if (! $join) {
                $entry->delete();
            } elseif (! $entry->exists()) {
                RaceEntry::create(['race_id' => $race->id, 'player_id' => $player->id, 'snapshot' => $this->snapshot($player)]);
            }
        });
    }

    /** Start with everyone signed up; builds are taken as they are right now. */
    public function startFun(): Race
    {
        $race = DB::transaction(function () {
            $race = $this->funRace();
            if (! $race || $race->status !== Race::SIGNUP) {
                throw new GameConflict('Es ist kein Spaßrennen zum Starten offen.');
            }
            if ($this->events->current()->refresh()->state === Event::RACING) {
                throw new GameConflict('Während des Event-Rennens geht kein Spaßrennen.');
            }
            $entries = $race->entries()->with('player')->get();
            if ($entries->isEmpty()) {
                throw new GameConflict('Noch hat sich niemand angemeldet.');
            }
            foreach ($entries as $entry) {
                $entry->update(['snapshot' => $this->snapshot($entry->player)]);
            }
            $race->update(['status' => Race::PENDING]);

            return $race;
        });

        return $this->handOver($race);
    }

    /** Close the sign-up or stop a running fun race. */
    public function cancelFun(): void
    {
        $race = $this->funRace() ?? throw new GameConflict('Es gibt kein offenes Spaßrennen.');
        if ($race->status === Race::RUNNING) {
            try {
                $this->game()->post("/internal/races/{$race->gameId()}/abort");
            } catch (Throwable) {
                // counts as stopped either way
            }
        }
        $race->update(['status' => Race::ABORTED, 'abort_reason' => 'Vom Admin beendet', 'ended_at' => now()]);
    }

    /** Whether the player takes part in a race that has not ended yet (then they must not be deleted or reset). */
    public function inActiveRace(Player $player): bool
    {
        return RaceEntry::query()->where('player_id', $player->id)
            ->whereIn('race_id', Race::query()->whereIn('status', [Race::SIGNUP, Race::PENDING, Race::RUNNING])->select('id'))->exists();
    }

    /** @return array<string, mixed>|null fun race summary (public part: status, level, how many joined) */
    public function funInfo(?Player $player = null): ?array
    {
        $race = $this->funRace();
        if (! $race) {
            return null;
        }
        $names = $race->entries()->with('player:id,name')->get()->pluck('player.name')->sort()->values();

        return [
            'id' => $race->gameId(),
            'status' => $race->status,
            'levelId' => $race->level_id,
            'count' => $names->count(),
            'names' => $names,
            'joined' => $player ? $race->entries()->where('player_id', $player->id)->exists() : null,
        ];
    }

    public function start(bool $includeNotReady): Race
    {
        $race = DB::transaction(function () use ($includeNotReady) {
            $event = $this->events->current()->refresh();
            if ($event->state !== Event::LOBBY) {
                throw new GameConflict('Das Rennen kann nur aus der Lobby gestartet werden.');
            }
            // The event race has priority: an open fun-race sign-up closes, a running fun race must end first.
            $fun = $this->funRace();
            if ($fun && $fun->status !== Race::SIGNUP) {
                throw new GameConflict('Erst das laufende Spaßrennen beenden.');
            }
            $fun?->update(['status' => Race::ABORTED, 'abort_reason' => 'Event-Rennen gestartet', 'ended_at' => now()]);
            $query = $event->players()->whereNotNull('claimed_at');
            if (! $includeNotReady) {
                $query->whereNotNull('ready_at');
            }
            $players = $query->orderBy('id')->get();
            if ($players->isEmpty()) {
                throw new GameConflict($includeNotReady ? 'Niemand ist angemeldet.' : 'Noch niemand ist bereit.');
            }
            $race = Race::create([
                'event_id' => $event->id,
                'status' => Race::PENDING,
                'level_id' => config('chicken.race_level'),
                'config_version' => $this->config->version(),
                'config_hash' => $this->config->hash,
            ]);
            foreach ($players as $player) {
                RaceEntry::create(['race_id' => $race->id, 'player_id' => $player->id, 'snapshot' => $this->snapshot($player)]);
            }
            // From here on nobody can change their build (ShopService::lockReason).
            $event->update(['state' => Event::RACING]);

            return $race;
        });

        return $this->handOver($race);
    }

    /** Fresh race with exactly the locked builds of an aborted one (runbook: explicit operator decision). */
    public function restart(): Race
    {
        $race = DB::transaction(function () {
            $last = $this->activeRace();
            if (! $last || $last->status !== Race::ABORTED) {
                throw new GameConflict('Neustart ist nur nach einem Abbruch möglich.');
            }
            $fresh = Race::create([
                'event_id' => $last->event_id,
                'status' => Race::PENDING,
                'level_id' => $last->level_id,
                'config_version' => $last->config_version,
                'config_hash' => $last->config_hash,
                'restart_of' => $last->id,
            ]);
            foreach ($last->entries as $entry) {
                RaceEntry::create(['race_id' => $fresh->id, 'player_id' => $entry->player_id, 'snapshot' => $entry->snapshot]);
            }
            $this->events->current()->update(['state' => Event::RACING]);

            return $fresh;
        });

        return $this->handOver($race);
    }

    /** After an abort the admin may reopen the lobby; builds become editable again. */
    public function backToLobby(): void
    {
        $last = $this->activeRace();
        if (! $last || ! in_array($last->status, [Race::ABORTED, Race::FAILED], true)) {
            throw new GameConflict('Zurück zur Lobby geht nur nach einem Abbruch.');
        }
        $this->events->current()->update(['state' => Event::LOBBY]);
    }

    /**
     * Throw away a finished but not yet published race (e.g. it ended because nobody could connect): it counts as
     * aborted, so the admin can restart it with the same builds or go back to the lobby. The results are ignored.
     */
    public function discard(): void
    {
        DB::transaction(function () {
            $event = $this->events->current()->refresh();
            $race = $this->activeRace();
            if ($event->state !== Event::FINISHED || ! $race || $race->status !== Race::FINISHED) {
                throw new GameConflict('Verwerfen geht nur bei einem beendeten, noch nicht veröffentlichten Rennen.');
            }
            $race->update(['status' => Race::ABORTED, 'abort_reason' => 'Ergebnis verworfen']);
            $event->update(['state' => Event::RACING]);
        });
    }

    public function abort(string $reason): void
    {
        $race = $this->activeRace();
        if (! $race || $race->status !== Race::RUNNING) {
            throw new GameConflict('Es läuft kein Rennen.');
        }
        try {
            $this->game()->post("/internal/races/{$race->gameId()}/abort");
        } catch (Throwable) {
            // The game server may be the reason for the abort; the race counts as aborted either way.
        }
        $race->update(['status' => Race::ABORTED, 'abort_reason' => $reason, 'ended_at' => now()]);
        AuditLog::record('admin', 'race_abort', $race->gameId(), ['reason' => $reason]);
    }

    /**
     * Results from the game server. Idempotent: a repeated delivery (lost response) changes nothing.
     *
     * @param  list<array<string, mixed>>  $standings
     */
    public function ingestResults(Race $race, array $standings): void
    {
        DB::transaction(function () use ($race, $standings) {
            $race->refresh();
            if ($race->status !== Race::RUNNING) {
                return; // finished already (retry) or aborted: nothing to do
            }
            $entries = $race->entries()->pluck('player_id')->all();
            foreach ($standings as $s) {
                $playerId = (int) ltrim((string) ($s['id'] ?? ''), 'p');
                if (! in_array($playerId, $entries, true)) {
                    // Unknown (e.g. deleted meanwhile): skip, so one entry never blocks the whole result.
                    Log::warning('race result for unknown participant skipped', ['race' => $race->id, 'id' => $s['id'] ?? null]);

                    continue;
                }
                RaceResult::query()->insertOrIgnore([
                    'race_id' => $race->id,
                    'player_id' => $playerId,
                    'status' => $s['status'] === 'finished' ? 'finished' : 'dnf',
                    'finish_ms' => isset($s['finishMs']) ? (int) round($s['finishMs']) : null,
                    'rank' => (int) $s['rank'],
                    'checkpoint' => (int) $s['checkpoint'],
                    'progress' => (int) $s['progress'],
                    'deaths' => (int) $s['deaths'],
                    'hits_dealt' => (int) $s['hitsDealt'],
                    'hits_taken' => (int) $s['hitsTaken'],
                ]);
            }
            $race->update(['status' => Race::FINISHED, 'ended_at' => now()]);
            if (! $race->isFun()) {
                $this->events->current()->update(['state' => Event::FINISHED]);
            }
        });
    }

    public function publish(): void
    {
        $event = $this->events->current();
        if ($event->state !== Event::FINISHED) {
            throw new GameConflict('Es gibt keine geprüften Ergebnisse zum Veröffentlichen.');
        }
        $event->update(['state' => Event::PUBLISHED]);
    }

    /** @return list<array<string, mixed>> */
    public function results(Race $race): array
    {
        $entries = $race->entries()->get()->keyBy('player_id');

        return $race->results()->with('player:id,name')->get()->map(fn (RaceResult $r) => [
            'rank' => $r->rank,
            'name' => $r->player->name,
            'chickenName' => $entries[$r->player_id]->snapshot['appearance']['chickenName'] ?? $r->player->name,
            'appearance' => $entries[$r->player_id]->snapshot['appearance'] ?? null,
            'status' => $r->status,
            'finishMs' => $r->finish_ms,
            'deaths' => $r->deaths,
            'hitsDealt' => $r->hits_dealt,
            'playerId' => $r->player_id,
        ])->values()->all();
    }

    /** @return array<string, mixed> immutable build of one participant */
    private function snapshot(Player $player): array
    {
        $loadout = $this->shop->loadout($player);
        $specialIds = array_column($this->config->data['specialItems'], 'id');
        $inventory = [];
        foreach ($loadout['inventory'] as $item) {
            if (in_array($item['itemId'], $specialIds, true)) {
                $inventory[$item['itemId']] = $item['quantity'];
            }
        }
        $equipped = array_values((array) $loadout['equipment']);

        return [
            'id' => "p{$player->id}",
            'name' => $player->name,
            'loadout' => ['training' => (object) array_filter((array) $loadout['training']), 'equipped' => $equipped],
            'inventory' => (object) $inventory,
            'appearance' => [
                'chickenName' => $loadout['profile']['chickenName'],
                'color' => $loadout['profile']['color'],
                'hair' => $loadout['profile']['hair'],
                'equipment' => $equipped,
            ],
        ];
    }

    /** Snapshot handshake: the game server must accept (same config hash) before anyone can join. */
    private function handOver(Race $race): Race
    {
        try {
            $response = $this->game()->post('/internal/races', [
                'raceId' => $race->gameId(),
                'levelId' => $race->level_id,
                'configHash' => $race->config_hash,
                'entries' => $race->entries()->orderBy('id')->get()->map(fn ($e) => self::forWire($e->snapshot))->values(),
            ]);
            if (! $response->successful()) {
                throw new GameConflict('Der Game-Server hat den Start abgelehnt: '.($response->json('error') ?? $response->status()));
            }
        } catch (Throwable $e) {
            $race->update(['status' => Race::FAILED, 'abort_reason' => mb_substr($e->getMessage(), 0, 300), 'ended_at' => now()]);
            if ($race->isFun()) {
                throw $e instanceof GameConflict ? $e : new GameConflict('Game-Server nicht erreichbar.');
            }
            $this->events->current()->update(['state' => Event::LOBBY]);
            throw $e instanceof GameConflict ? $e : new GameConflict('Game-Server nicht erreichbar – zurück in der Lobby.');
        }
        $race->update(['status' => Race::RUNNING, 'started_at' => now()]);

        return $race;
    }

    /**
     * PHP decodes an empty JSON object as an empty array; the game server expects objects for these maps.
     *
     * @param  array<string, mixed>  $snapshot
     * @return array<string, mixed>
     */
    private static function forWire(array $snapshot): array
    {
        $snapshot['loadout']['training'] = (object) ($snapshot['loadout']['training'] ?? []);
        $snapshot['inventory'] = (object) ($snapshot['inventory'] ?? []);

        return $snapshot;
    }

    private function game(): PendingRequest
    {
        return Http::baseUrl(config('chicken.game_internal_url'))->withToken((string) config('chicken.service_secret'))->acceptJson()->timeout(10);
    }
}
