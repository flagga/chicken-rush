<?php

namespace App\Http\Controllers;

use App\Models\Event;
use App\Models\PersonalAnswer;
use App\Models\Player;
use App\Models\PlayerSession;
use App\Services\ChickenLooks;
use App\Services\EventSetup;
use App\Services\GameConfig;
use App\Services\GameConflict;
use App\Services\GameValidation;
use App\Services\QuizService;
use App\Services\RaceService;
use App\Services\SessionTokens;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PlayerController
{
    public function __construct(private readonly EventSetup $events, private readonly GameConfig $config, private readonly RaceService $races) {}

    /** Public: event phase, schedule and round releases (times are UTC ISO strings; the UI shows Europe/Vienna). */
    public function event(): JsonResponse
    {
        $event = $this->events->current();
        $now = now();

        return response()->json([
            'name' => $event->name,
            'state' => $event->state,
            'paused' => $event->isPaused(),
            'timezone' => $event->timezone,
            'eventDate' => $event->event_date?->toDateString(),
            'racePlannedAt' => $event->race_planned_at?->toIso8601String(),
            'serverTime' => $now->toIso8601String(),
            'configVersion' => $this->config->version(),
            'rounds' => $event->rounds->map(fn ($r) => [
                'index' => $r->index,
                'opensAt' => $r->opens_at?->toIso8601String(),
                'open' => $event->quizPhaseActive() && $r->isOpen($now),
            ])->values(),
            // Public part of an open fun race: the app shows a "join" banner and polls faster meanwhile.
            'funRace' => ($fun = $this->races->funInfo()) ? ['status' => $fun['status'], 'levelId' => $fun['levelId'], 'count' => $fun['count']] : null,
        ]);
    }

    /** Public: names to pick from on the login screen (only once the admin opened the event). */
    public function roster(): JsonResponse
    {
        $event = $this->events->current();
        if ($event->state === Event::SETUP) {
            return response()->json(['open' => false, 'players' => []]);
        }

        return response()->json([
            'open' => true,
            'players' => $event->players()->orderBy('name')->get(['id', 'name', 'claimed_at'])
                ->map(fn ($p) => ['id' => $p->id, 'name' => $p->name, 'claimed' => $p->claimed_at !== null]),
        ]);
    }

    /** First claim wins; the same browser can come back; a second browser needs the admin to reset the name. */
    public function claim(Request $request): JsonResponse
    {
        $data = $request->validate(['playerId' => ['required', 'integer']]);
        $event = $this->events->current();
        if ($event->state === Event::SETUP) {
            throw new GameConflict('Die Anmeldung ist noch nicht geöffnet.');
        }
        $token = SessionTokens::generate();
        $player = DB::transaction(function () use ($data, $event, $request, $token) {
            $player = Player::query()->where('event_id', $event->id)->whereKey($data['playerId'])->first();
            if (! $player) {
                throw new GameValidation('Unbekannter Name.');
            }
            if ($player->claimed_at !== null) {
                $own = $request->cookie(SessionTokens::PLAYER_COOKIE);
                $mine = is_string($own) && PlayerSession::query()->where('player_id', $player->id)->where('token_hash', SessionTokens::hash($own))->whereNull('revoked_at')->exists();
                if (! $mine) {
                    throw new GameConflict('Dieser Name ist bereits angemeldet. Falls du das nicht warst, wende dich an den Admin.');
                }

                return $player;
            }
            $player->update(['claimed_at' => now()]);
            PlayerSession::create(['player_id' => $player->id, 'token_hash' => SessionTokens::hash($token), 'last_seen_at' => now()]);

            return $player;
        });
        $response = response()->json(['player' => $this->playerPayload($player)]);
        if ($player->sessions()->where('token_hash', SessionTokens::hash($token))->exists()) {
            $response->withCookie(SessionTokens::cookie($request, SessionTokens::PLAYER_COOKIE, $token, config('chicken.player_session_minutes')));
        }

        return $response;
    }

    /** Like `me`, but answers `{player: null}` instead of 401 when nobody is signed in (the app asks on every page load). */
    public function session(Request $request, QuizService $quiz): JsonResponse
    {
        return $request->attributes->get('player') ? $this->me($request, $quiz) : response()->json(['player' => null]);
    }

    public function me(Request $request, QuizService $quiz): JsonResponse
    {
        $player = $request->attributes->get('player');
        $rank = collect($quiz->leaderboard($this->events->current()))->firstWhere('playerId', $player->id);

        return response()->json(['player' => $this->playerPayload($player) + ['quizRank' => $rank['rank'] ?? null, 'correct' => $rank['correct'] ?? 0]]);
    }

    /**
     * The stall (docs/UX_PLAN.md): every chicken that has hatched (claimed its name), how it looks, whether it stands at
     * the start line and its place in the pecking order (quiz). No equipment, coins or answers.
     */
    public function coop(Request $request, QuizService $quiz, ChickenLooks $looks): JsonResponse
    {
        $event = $this->events->current();
        $me = $request->attributes->get('player')->id;
        $players = $event->players()->whereNotNull('claimed_at')->orderBy('name')->get(['id', 'name', 'ready_at']);
        $look = $looks->of($players->pluck('name', 'id')->all());
        $ranks = collect($quiz->leaderboard($event))->keyBy('playerId');

        return response()->json([
            'players' => $players->map(fn ($p) => [
                'id' => $p->id,
                'name' => $p->name,
                ...$look[$p->id],
                'ready' => $p->ready_at !== null,
                'rank' => $ranks[$p->id]['rank'] ?? null,
                'correct' => $ranks[$p->id]['correct'] ?? 0,
                'me' => $p->id === $me,
            ])->values(),
        ]);
    }

    /** Marks a story moment or one of Oma's lines as seen (keys like "legend", "oma:shop"). */
    public function seen(Request $request): JsonResponse
    {
        $data = $request->validate(['key' => ['required', 'string', 'max:40', 'regex:/^[a-z0-9:_-]+$/']]);
        $player = $request->attributes->get('player');
        $seen = $player->seen ?? [];
        if (! in_array($data['key'], $seen, true) && count($seen) < 100) {
            $seen[] = $data['key'];
            $player->update(['seen' => $seen]);
        }

        return response()->json(['seen' => $seen]);
    }

    public function questionnaire(Request $request): JsonResponse
    {
        $player = $request->attributes->get('player');
        $event = $this->events->current();
        $answers = PersonalAnswer::query()->where('player_id', $player->id)->pluck('option_id', 'question_id');

        return response()->json([
            'submitted' => $player->questionnaire_submitted_at !== null,
            'questions' => $event->questions()->with('options')->get()->map(fn ($q) => [
                'id' => $q->id,
                'position' => $q->position,
                'prompt' => $q->prompt,
                'options' => $q->options->map(fn ($o) => ['id' => $o->id, 'label' => $o->label])->values(),
                'answer' => $answers[$q->id] ?? null,
            ])->values(),
        ]);
    }

    /** All answers at once, exactly one per question, immutable afterwards. */
    public function submitQuestionnaire(Request $request): JsonResponse
    {
        $data = $request->validate([
            'answers' => ['required', 'array'],
            'answers.*.questionId' => ['required', 'integer'],
            'answers.*.optionId' => ['required', 'integer'],
        ]);
        $player = $request->attributes->get('player');
        $event = $this->events->current();
        DB::transaction(function () use ($data, $player, $event) {
            $player->refresh();
            if ($player->questionnaire_submitted_at !== null) {
                throw new GameConflict('Der Fragebogen ist bereits abgegeben.');
            }
            if (! in_array($event->refresh()->state, [Event::QUESTIONNAIRE, Event::QUIZ, Event::LOBBY], true)) {
                throw new GameConflict('Der Fragebogen ist gerade nicht offen.');
            }
            $questions = $event->questions()->with('options')->get()->keyBy('id');
            $given = collect($data['answers'])->mapWithKeys(fn ($a) => [(int) $a['questionId'] => (int) $a['optionId']]);
            if ($given->count() !== $questions->count() || $given->keys()->diff($questions->keys())->isNotEmpty()) {
                throw new GameValidation('Bitte jede Frage genau einmal beantworten.');
            }
            foreach ($given as $questionId => $optionId) {
                if (! $questions[$questionId]->options->contains('id', $optionId)) {
                    throw new GameValidation('Ungültige Antwortoption.');
                }
                PersonalAnswer::create(['player_id' => $player->id, 'question_id' => $questionId, 'option_id' => $optionId]);
            }
            $player->update(['questionnaire_submitted_at' => now()]);
        });

        return response()->json(['submitted' => true]);
    }

    /** @return array<string, mixed> */
    private function playerPayload(Player $player): array
    {
        return [
            'id' => $player->id,
            'name' => $player->name,
            'coins' => $player->coins_cached,
            'questionnaireSubmitted' => $player->questionnaire_submitted_at !== null,
            'eligible' => $player->eligible,
            'ready' => $player->ready_at !== null,
            'seen' => $player->seen ?? [],
            // The own chicken as the header shows it, with what it wears (the own build is not secret to oneself).
            'chicken' => app(ChickenLooks::class)->of([$player->id => $player->name])[$player->id]
                + ['equipment' => DB::table('equipment')->where('player_id', $player->id)->orderBy('slot')->pluck('item_id')->all()],
        ];
    }
}
