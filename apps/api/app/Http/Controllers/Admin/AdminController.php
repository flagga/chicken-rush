<?php

namespace App\Http\Controllers\Admin;

use App\Models\AdminSession;
use App\Models\AuditLog;
use App\Models\Event;
use App\Models\PersonalAnswer;
use App\Models\Player;
use App\Models\QuizSubmission;
use App\Models\Race;
use App\Services\EventSetup;
use App\Services\GameConflict;
use App\Services\GameValidation;
use App\Services\QuizService;
use App\Services\RaceService;
use App\Services\RaceTickets;
use App\Services\SessionTokens;
use App\Services\ShopService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class AdminController
{
    /** Levels a fun race can run on (levels/*.json the game server knows). */
    private const FUN_LEVELS = ['track', 'buero', 'stall', 'aquarium', 'weltall', 'freistadt', 'comic', 'finale', 'training'];

    public function __construct(private readonly EventSetup $events, private readonly QuizService $quiz, private readonly RaceService $races, private readonly ShopService $shop) {}

    public function login(Request $request): JsonResponse
    {
        $data = $request->validate(['password' => ['required', 'string', 'max:200']]);
        $expected = (string) config('chicken.admin_password');
        if ($expected === '' || ! hash_equals($expected, $data['password'])) {
            AuditLog::record('admin', 'login_failed');

            return response()->json(['message' => 'Falsches Passwort.'], 401);
        }
        $token = SessionTokens::generate();
        AdminSession::create(['token_hash' => SessionTokens::hash($token), 'expires_at' => now()->addMinutes(config('chicken.admin_session_minutes'))]);
        AuditLog::record('admin', 'login');

        return response()->json(['ok' => true])->withCookie(SessionTokens::cookie($request, SessionTokens::ADMIN_COOKIE, $token, config('chicken.admin_session_minutes')));
    }

    public function logout(Request $request): JsonResponse
    {
        $token = $request->cookie(SessionTokens::ADMIN_COOKIE);
        if (is_string($token)) {
            AdminSession::query()->where('token_hash', SessionTokens::hash($token))->delete();
        }

        return response()->json(['ok' => true])->withCookie(SessionTokens::forget(SessionTokens::ADMIN_COOKIE));
    }

    /**
     * A consistent copy of the whole database (VACUUM INTO, safe while players keep playing) as a download, for the
     * backups before the event, after the quiz and after the race (docs/DEPLOYMENT_MITTWALD.md).
     */
    public function backup(): BinaryFileResponse
    {
        $file = storage_path('app/backup-'.now()->format('Ymd-His').'-'.bin2hex(random_bytes(4)).'.sqlite');
        DB::statement('VACUUM INTO ?', [$file]);
        AuditLog::record('admin', 'backup');

        return response()->download($file, 'chicken-rush-'.now()->format('Y-m-d-Hi').'.sqlite')->deleteFileAfterSend();
    }

    public function overview(): JsonResponse
    {
        $event = $this->events->current();
        $tz = $event->timezone;
        $correct = QuizSubmission::query()->selectRaw('guesser_id, SUM(correct_count) as c, COUNT(*) as n')->groupBy('guesser_id')->get()->keyBy('guesser_id');

        return response()->json([
            'event' => [
                'name' => $event->name,
                'state' => $event->state,
                'paused' => $event->isPaused(),
                'timezone' => $tz,
                'eventDate' => $event->event_date?->toDateString(),
                'raceTime' => $event->race_planned_at?->setTimezone($tz)->format('H:i'),
                'rosterFrozenAt' => $event->roster_frozen_at?->toIso8601String(),
                'rounds' => $event->rounds->map(fn ($r) => [
                    'index' => $r->index,
                    'time' => $r->opens_at?->setTimezone($tz)->format('H:i'),
                    'override' => $r->override_state,
                    'open' => $event->quizPhaseActive() && $r->isOpen(now()),
                ])->values(),
            ],
            'players' => $event->players()->orderBy('name')->get()->map(fn (Player $p) => [
                'id' => $p->id,
                'name' => $p->name,
                'claimed' => $p->claimed_at !== null,
                'questionnaire' => $p->questionnaire_submitted_at !== null,
                'eligible' => $p->eligible,
                'coins' => $p->coins_cached,
                'correct' => (int) ($correct[$p->id]->c ?? 0),
                'answeredQuestions' => (int) ($correct[$p->id]->n ?? 0),
            ])->values(),
            'questions' => $event->questions()->with('options')->get()->map(fn ($q) => [
                'id' => $q->id,
                'prompt' => $q->prompt,
                'options' => $q->options->pluck('label')->values(),
            ])->values(),
            'allowDemoData' => (bool) config('chicken.allow_demo_data'),
            'lobby' => $this->races->lobby(),
            'race' => $this->raceInfo(),
            'fun' => $this->races->funInfo(),
            'lastFun' => $this->lastFunInfo(),
        ]);
    }

    /** @return array<string, mixed>|null */
    private function raceInfo(): ?array
    {
        $race = $this->races->activeRace();
        if (! $race) {
            return null;
        }

        return [
            'id' => $race->gameId(),
            'status' => $race->status,
            'participants' => $race->entries()->count(),
            'abortReason' => $race->abort_reason,
            'startedAt' => $race->started_at?->toIso8601String(),
            'results' => $race->status === Race::FINISHED ? $this->races->results($race) : [],
        ];
    }

    /** @return array<string, mixed>|null the last finished or stopped fun race with its results */
    private function lastFunInfo(): ?array
    {
        $race = $this->races->lastFunRace();
        if (! $race || in_array($race->status, [Race::SIGNUP, Race::PENDING, Race::RUNNING], true)) {
            return null;
        }

        return ['id' => $race->gameId(), 'status' => $race->status, 'levelId' => $race->level_id, 'results' => $race->status === Race::FINISHED ? $this->races->results($race) : []];
    }

    /** Fun race: open the sign-up (with a level), start it, or close/stop it. */
    public function funRace(Request $request, string $action): JsonResponse
    {
        $d = $request->validate(['levelId' => ['nullable', 'string', 'in:'.implode(',', self::FUN_LEVELS)]]);
        match ($action) {
            'open' => $this->races->openFun($d['levelId'] ?? config('chicken.race_level')),
            'start' => $this->races->startFun(),
            'cancel' => $this->races->cancelFun(),
        };
        AuditLog::record('admin', "fun_race_{$action}", 'race', $d);

        return $this->overview();
    }

    /** One player's build and balance for the edit panel. */
    public function player(int $player): JsonResponse
    {
        $model = $this->events->current()->players()->findOrFail($player);

        return response()->json(['id' => $model->id, 'name' => $model->name] + $this->shop->loadout($model));
    }

    /** Edit a player: rename and/or set the coin balance. */
    public function updatePlayer(Request $request, int $player): JsonResponse
    {
        $d = $request->validate(['name' => ['sometimes', 'string', 'min:1', 'max:40'], 'coins' => ['sometimes', 'integer', 'min:0', 'max:100000']]);
        $model = $this->events->current()->players()->findOrFail($player);
        if (isset($d['name'])) {
            $name = trim(preg_replace('/\s+/u', ' ', $d['name']));
            $taken = $this->events->current()->players()->where('normalized_name', Player::normalize($name))->where('id', '!=', $model->id)->exists();
            if ($name === '' || $taken) {
                throw new GameValidation('Dieser Name ist leer oder schon vergeben.');
            }
            $model->update(['name' => $name, 'normalized_name' => Player::normalize($name)]);
        }
        if (isset($d['coins'])) {
            $this->shop->setCoins($model, (int) $d['coins']);
        }
        AuditLog::record('admin', 'player_update', "player:{$player}", $d);

        return $this->overview();
    }

    /** Give back the whole build (items and training at the price paid). */
    public function resetBuild(int $player): JsonResponse
    {
        $model = $this->events->current()->players()->findOrFail($player);
        if ($this->races->inActiveRace($model)) {
            throw new GameConflict('Der Teilnehmer ist gerade in einem Rennen.');
        }
        $refund = $this->shop->resetBuild($model);
        AuditLog::record('admin', 'player_reset_build', "player:{$player}", ['refund' => $refund]);

        return $this->overview();
    }

    public function race(Request $request, string $action): JsonResponse
    {
        $d = $request->validate(['includeNotReady' => ['boolean'], 'reason' => ['nullable', 'string', 'max:300']]);
        match ($action) {
            'start' => $this->races->start((bool) ($d['includeNotReady'] ?? false)),
            'abort' => $this->races->abort($d['reason'] ?? 'Abbruch durch Admin'),
            'restart' => $this->races->restart(),
            'back-to-lobby' => $this->races->backToLobby(),
            'publish' => $this->races->publish(),
            'discard' => $this->races->discard(),
        };
        AuditLog::record('admin', "race_{$action}", 'race', $d);

        return $this->overview();
    }

    /** Watch-only ticket so the admin can follow the race. */
    public function raceTicket(): JsonResponse
    {
        $race = $this->races->activeRace();
        if (! $race || $race->status !== Race::RUNNING) {
            $race = $this->races->funRace();
        }
        if (! $race || $race->status !== Race::RUNNING) {
            throw new GameConflict('Es läuft kein Rennen.');
        }

        return response()->json(['raceId' => $race->gameId(), 'ticket' => RaceTickets::forAdmin($race->gameId())]);
    }

    public function schedule(Request $request): JsonResponse
    {
        $data = $request->validate([
            'eventDate' => ['required', 'date_format:Y-m-d'],
            'roundTimes' => ['required', 'array', 'size:'.$this->events->current()->rounds->count()],
            'roundTimes.*' => ['required', 'date_format:H:i'],
            'raceTime' => ['nullable', 'date_format:H:i'],
        ]);
        $event = $this->events->current();
        $this->events->schedule($event, $data['eventDate'], $data['roundTimes'], $data['raceTime'] ?? null);
        AuditLog::record('admin', 'schedule', 'event', $data);

        return $this->overview();
    }

    public function transition(string $action): JsonResponse
    {
        $event = $this->events->current();
        match ($action) {
            'open' => $this->open($event),
            'start-quiz' => $this->quiz->freezeAndAssign($event),
            'open-lobby' => $this->races->openLobby(),
            'pause' => $event->update(['paused_at' => now()]),
            'resume' => $event->update(['paused_at' => null]),
            default => throw new GameValidation('Unbekannte Aktion.'),
        };
        AuditLog::record('admin', "event_{$action}", 'event');

        return $this->overview();
    }

    /**
     * Back to the start (e.g. after a test day): every answer, tip, coin, purchase, race and login is deleted, the event
     * returns to "setup". Questions and the schedule stay; the participant list stays unless `keepPlayers` is false.
     * Needs the word ZURÜCKSETZEN typed in; refused while a race is about to start or running.
     */
    public function resetEvent(Request $request): JsonResponse
    {
        $d = $request->validate(['confirm' => ['required', 'string'], 'keepPlayers' => ['required', 'boolean']]);
        if ($d['confirm'] !== 'ZURÜCKSETZEN') {
            throw new GameValidation('Zum Bestätigen ZURÜCKSETZEN eintippen.');
        }
        $event = $this->events->current();
        if (Race::query()->where('event_id', $event->id)->whereIn('status', [Race::PENDING, Race::RUNNING])->exists()) {
            throw new GameConflict('Gerade läuft ein Rennen. Bitte erst abbrechen.');
        }
        DB::transaction(function () use ($event, $d) {
            $players = $event->players()->select('id');
            $questions = $event->questions()->select('id');
            DB::table('quiz_guesses')->whereIn('assignment_id', DB::table('quiz_assignments')->whereIn('question_id', $questions)->select('id'))->delete();
            DB::table('quiz_submissions')->whereIn('question_id', $questions)->delete();
            DB::table('quiz_assignments')->whereIn('question_id', $questions)->delete();
            DB::table('personal_answers')->whereIn('question_id', $questions)->delete();
            $races = Race::query()->where('event_id', $event->id)->select('id');
            DB::table('race_results')->whereIn('race_id', $races)->delete();
            DB::table('race_entries')->whereIn('race_id', $races)->delete();
            Race::query()->where('event_id', $event->id)->delete();
            foreach (['coin_ledger', 'inventory', 'equipment', 'attribute_levels', 'chicken_profiles', 'player_sessions'] as $table) {
                DB::table($table)->whereIn('player_id', $players)->delete();
            }
            if ($d['keepPlayers']) {
                $event->players()->update(['claimed_at' => null, 'questionnaire_submitted_at' => null, 'eligible' => false, 'ready_at' => null, 'coins_cached' => 0, 'seen' => null]);
            } else {
                $event->players()->delete();
            }
            $event->rounds()->update(['override_state' => null]);
            $event->update(['state' => Event::SETUP, 'paused_at' => null, 'roster_frozen_at' => null, 'assignment_seed' => null]);
        });
        AuditLog::record('admin', 'event_reset', 'event', ['keepPlayers' => $d['keepPlayers']]);

        return $this->overview();
    }

    private function open(Event $event): void
    {
        if ($event->state !== Event::SETUP) {
            throw new GameConflict('Das Event ist bereits geöffnet.');
        }
        if ($event->players()->count() === 0) {
            throw new GameConflict('Bitte zuerst die Teilnehmerliste importieren.');
        }
        $event->update(['state' => Event::QUESTIONNAIRE]);
    }

    public function roundOverride(Request $request, int $index): JsonResponse
    {
        $data = $request->validate(['override' => ['nullable', 'in:open,closed']]);
        $round = $this->events->current()->rounds()->where('index', $index)->firstOrFail();
        $round->update(['override_state' => $data['override'] ?? null]);
        AuditLog::record('admin', 'round_override', "round:{$index}", $data);

        return $this->overview();
    }

    /** One name per line; duplicates (case/whitespace-insensitive) are skipped. */
    public function importPlayers(Request $request): JsonResponse
    {
        $data = $request->validate(['names' => ['required', 'string', 'max:10000']]);
        $event = $this->events->current();
        $added = 0;
        DB::transaction(function () use ($data, $event, &$added) {
            foreach (preg_split('/\R/u', $data['names']) as $line) {
                $name = trim(preg_replace('/\s+/u', ' ', $line));
                if ($name === '' || mb_strlen($name) > 40) {
                    continue;
                }
                $added += Player::query()->insertOrIgnore([
                    'event_id' => $event->id, 'name' => $name, 'normalized_name' => Player::normalize($name), 'created_at' => now(), 'updated_at' => now(),
                ]);
            }
        });
        AuditLog::record('admin', 'players_import', 'players', ['added' => $added]);

        return $this->overview();
    }

    public function deletePlayer(int $player): JsonResponse
    {
        $event = $this->events->current();
        $model = $event->players()->findOrFail($player);
        if ($model->eligible || $model->questionnaire_submitted_at !== null) {
            throw new GameConflict('Teilnehmer mit abgegebenem Fragebogen können nicht gelöscht werden.');
        }
        if ($this->races->inActiveRace($model)) {
            throw new GameConflict('Der Teilnehmer ist gerade in einem Rennen.');
        }
        $model->delete();
        AuditLog::record('admin', 'player_delete', "player:{$player}");

        return $this->overview();
    }

    /** Frees a name so its owner can claim it again from another browser. */
    public function resetSession(int $player): JsonResponse
    {
        $model = $this->events->current()->players()->findOrFail($player);
        DB::transaction(function () use ($model) {
            $model->sessions()->update(['revoked_at' => now()]);
            $model->update(['claimed_at' => null]);
        });
        AuditLog::record('admin', 'session_reset', "player:{$player}");

        return $this->overview();
    }

    /** Questions can only change before the event opens, so nobody answers a different question than others. */
    public function updateQuestions(Request $request): JsonResponse
    {
        $event = $this->events->current();
        $count = $event->questions()->count();
        $data = $request->validate([
            'questions' => ['required', 'array', "size:{$count}"],
            'questions.*.prompt' => ['required', 'string', 'max:300'],
            'questions.*.options' => ['required', 'array', 'size:4'],
            'questions.*.options.*' => ['required', 'string', 'max:120'],
        ]);
        if ($event->state !== Event::SETUP) {
            throw new GameConflict('Fragen sind nach dem Öffnen des Events gesperrt.');
        }
        DB::transaction(function () use ($event, $data) {
            foreach ($event->questions()->with('options')->get()->values() as $i => $question) {
                $question->update(['prompt' => $data['questions'][$i]['prompt']]);
                foreach ($question->options as $j => $option) {
                    $option->update(['label' => $data['questions'][$i]['options'][$j]]);
                }
            }
        });
        AuditLog::record('admin', 'questions_update', 'questions');

        return $this->overview();
    }

    /** Local testing: fake players with random questionnaires (never real colleagues). */
    public function demoPlayers(Request $request): JsonResponse
    {
        if (! config('chicken.allow_demo_data')) {
            throw new GameConflict('Testdaten sind deaktiviert (ALLOW_DEMO_DATA=1).');
        }
        $data = $request->validate(['count' => ['required', 'integer', 'min:1', 'max:40']]);
        $event = $this->events->current();
        DB::transaction(function () use ($event, $data) {
            $questions = $event->questions()->with('options')->get();
            $offset = $event->players()->where('name', 'like', 'Testhuhn %')->count();
            for ($i = 1; $i <= $data['count']; $i++) {
                $name = 'Testhuhn '.($offset + $i);
                $player = Player::create(['event_id' => $event->id, 'name' => $name, 'normalized_name' => Player::normalize($name), 'claimed_at' => now(), 'questionnaire_submitted_at' => now()]);
                foreach ($questions as $q) {
                    PersonalAnswer::create(['player_id' => $player->id, 'question_id' => $q->id, 'option_id' => $q->options->random()->id]);
                }
            }
        });
        AuditLog::record('admin', 'demo_players', 'players', $data);

        return $this->overview();
    }
}
