<?php

namespace App\Services;

use App\Models\Event;
use App\Models\PersonalAnswer;
use App\Models\Player;
use App\Models\Question;
use App\Models\QuizAssignment;
use App\Models\QuizGuess;
use App\Models\QuizRound;
use App\Models\QuizSubmission;
use Illuminate\Support\Facades\DB;

final class QuizService
{
    public function __construct(
        private readonly GameConfig $config,
        private readonly CoinLedger $ledger,
        private readonly AssignmentGenerator $generator,
    ) {}

    /** Freezes the roster (complete questionnaires only) and persists all assignments in one transaction. */
    public function freezeAndAssign(Event $event): int
    {
        return DB::transaction(function () use ($event) {
            $event->refresh();
            if ($event->state !== Event::QUESTIONNAIRE) {
                throw new GameConflict('Das Quiz kann nur aus der Fragebogen-Phase gestartet werden.');
            }
            $eligible = $event->players()->whereNotNull('questionnaire_submitted_at')->orderBy('id')->pluck('id')->all();
            $min = $this->config->data['quiz']['minEligiblePlayers'];
            if (count($eligible) < $min) {
                throw new GameConflict("Mindestens {$min} vollständige Fragebögen nötig, vorhanden: ".count($eligible).'.');
            }
            $seed = random_int(1, 2 ** 31 - 1);
            $questions = $event->questions()->get();
            $plan = $this->generator->generate($eligible, $questions->count(), $this->config->data['quiz']['targetsPerQuestion'], $seed);
            $rows = [];
            foreach ($questions->values() as $q => $question) {
                foreach ($plan[$q] as $guesser => $targets) {
                    foreach ($targets as $order => $target) {
                        $rows[] = ['question_id' => $question->id, 'guesser_id' => $guesser, 'target_id' => $target, 'display_order' => $order];
                    }
                }
            }
            foreach (array_chunk($rows, 300) as $chunk) {
                QuizAssignment::query()->insert($chunk);
            }
            $event->players()->whereIn('id', $eligible)->update(['eligible' => true]);
            $event->update(['state' => Event::QUIZ, 'roster_frozen_at' => now(), 'assignment_seed' => $seed]);

            return count($eligible);
        });
    }

    /**
     * Rounds with the player's questions, targets and — only after submission — the real answers.
     *
     * @return list<array<string, mixed>>
     */
    public function roundsFor(Event $event, Player $player): array
    {
        $now = now();
        $questions = $event->questions()->with('options')->get()->groupBy('round_index');
        $assignments = QuizAssignment::query()->with('target:id,name')->where('guesser_id', $player->id)->orderBy('display_order')->get()->groupBy('question_id');
        $submissions = QuizSubmission::query()->with('guesses')->where('guesser_id', $player->id)->get()->keyBy('question_id');

        return $event->rounds->map(function (QuizRound $round) use ($questions, $assignments, $submissions, $now, $event) {
            $open = $event->quizPhaseActive() && $round->isOpen($now);
            $items = ($questions[$round->index] ?? collect())->map(function (Question $question) use ($assignments, $submissions, $open) {
                $submission = $submissions[$question->id] ?? null;
                $mine = $assignments[$question->id] ?? collect();
                $base = [
                    'id' => $question->id,
                    'prompt' => $question->prompt,
                    'options' => $question->options->map(fn ($o) => ['id' => $o->id, 'label' => $o->label])->values(),
                    'submitted' => $submission !== null,
                ];
                if (! $open && ! $submission) {
                    return $base; // closed: no targets either
                }
                $actual = $submission ? $this->actualAnswers($question, $mine->pluck('target_id')->all()) : [];
                $guessByAssignment = $submission ? $submission->guesses->keyBy('assignment_id') : collect();
                $base['targets'] = $mine->map(fn (QuizAssignment $a) => array_filter([
                    'assignmentId' => $a->id,
                    'playerId' => $a->target_id,
                    'name' => $a->target->name,
                    'guess' => $guessByAssignment[$a->id]->option_id ?? null,
                    'actual' => $actual[$a->target_id] ?? null,
                    'correct' => isset($guessByAssignment[$a->id]) ? $guessByAssignment[$a->id]->correct : null,
                ], fn ($v) => $v !== null))->values();
                if ($submission) {
                    $base['correctCount'] = $submission->correct_count;
                }

                return $base;
            })->values();

            return [
                'index' => $round->index,
                'opensAt' => $round->opens_at?->toIso8601String(),
                'open' => $open,
                'questions' => $items,
            ];
        })->values()->all();
    }

    /**
     * Locks in all guesses for one question, books the rewards and returns the reveal. Idempotent:
     * a retry after success returns the stored result and never pays twice.
     *
     * @param  array<int, int>  $guesses  assignment id => option id
     * @return array<string, mixed>
     */
    public function submit(Event $event, Player $player, Question $question, array $guesses): array
    {
        $result = DB::transaction(function () use ($event, $player, $question, $guesses) {
            $event->refresh();
            $player->refresh();
            $existing = QuizSubmission::query()->where('guesser_id', $player->id)->where('question_id', $question->id)->first();
            if ($existing) {
                return ['submission' => $existing, 'fresh' => false];
            }
            $this->assertCanSubmit($event, $player, $question);

            $assignments = QuizAssignment::query()->where('guesser_id', $player->id)->where('question_id', $question->id)->get()->keyBy('id');
            $k = $this->config->data['quiz']['targetsPerQuestion'];
            $validOptions = $question->options()->pluck('id')->all();
            if (count($guesses) !== $k || array_diff(array_keys($guesses), $assignments->keys()->all()) !== [] || $assignments->count() !== $k) {
                throw new GameValidation("Genau {$k} Tipps zu den zugeteilten Personen nötig.");
            }
            foreach ($guesses as $optionId) {
                if (! in_array($optionId, $validOptions, true)) {
                    throw new GameValidation('Ungültige Antwortoption.');
                }
            }

            $actual = $this->actualAnswers($question, $assignments->pluck('target_id')->all());
            $submission = QuizSubmission::create(['guesser_id' => $player->id, 'question_id' => $question->id, 'correct_count' => 0, 'submitted_at' => now()]);
            $correct = 0;
            foreach ($guesses as $assignmentId => $optionId) {
                $hit = ($actual[$assignments[$assignmentId]->target_id] ?? null) === $optionId;
                $correct += $hit ? 1 : 0;
                QuizGuess::create(['submission_id' => $submission->id, 'assignment_id' => $assignmentId, 'option_id' => $optionId, 'correct' => $hit]);
            }
            $submission->update(['correct_count' => $correct]);

            $economy = $this->config->data['economy'];
            if ($correct > 0) {
                $this->ledger->book($player, $correct * $economy['rewardPerCorrectGuess'], 'quiz_correct', "question:{$question->id}", "quiz-correct:{$player->id}:{$question->id}");
            }
            // Participation bonus once both questions of the round are done.
            $roundQuestionIds = $event->questions()->where('round_index', $question->round_index)->pluck('id');
            $done = QuizSubmission::query()->where('guesser_id', $player->id)->whereIn('question_id', $roundQuestionIds)->count();
            if ($done === $roundQuestionIds->count()) {
                $this->ledger->book($player, $economy['rewardPerCompletedRound'], 'quiz_round', "round:{$question->round_index}", "quiz-round:{$player->id}:{$question->round_index}");
            }

            return ['submission' => $submission, 'fresh' => true];
        });

        return $this->reveal($player->refresh(), $question, $result['submission'], $result['fresh']);
    }

    /** @return array<string, mixed> */
    private function reveal(Player $player, Question $question, QuizSubmission $submission, bool $fresh): array
    {
        $assignments = QuizAssignment::query()->with('target:id,name')->where('guesser_id', $player->id)->where('question_id', $question->id)->orderBy('display_order')->get();
        $actual = $this->actualAnswers($question, $assignments->pluck('target_id')->all());
        $guesses = $submission->guesses()->get()->keyBy('assignment_id');
        $economy = $this->config->data['economy'];

        return [
            'questionId' => $question->id,
            'fresh' => $fresh,
            'correctCount' => $submission->correct_count,
            'coinsEarned' => $submission->correct_count * $economy['rewardPerCorrectGuess'],
            'balance' => $player->coins_cached,
            'targets' => $assignments->map(fn ($a) => [
                'assignmentId' => $a->id,
                'playerId' => $a->target_id,
                'name' => $a->target->name,
                'guess' => $guesses[$a->id]->option_id ?? null,
                'actual' => $actual[$a->target_id] ?? null,
                'correct' => (bool) ($guesses[$a->id]->correct ?? false),
            ])->values(),
        ];
    }

    private function assertCanSubmit(Event $event, Player $player, Question $question): void
    {
        if (! $event->quizPhaseActive()) {
            throw new GameConflict('Das Quiz ist gerade nicht aktiv.');
        }
        if ($event->isPaused()) {
            throw new GameConflict('Das Spiel ist pausiert.');
        }
        if (! $player->eligible) {
            throw new GameConflict('Du bist nicht für das Quiz eingeteilt (Fragebogen fehlte beim Start).');
        }
        if ($player->ready_at !== null) {
            throw new GameConflict('Du bist bereit für das Rennen. Hebe „Bereit“ auf, um weiterzuspielen.');
        }
        $round = $event->rounds->firstWhere('index', $question->round_index);
        if (! $round || ! $round->isOpen(now())) {
            throw new GameConflict('Diese Runde ist noch nicht freigeschaltet.');
        }
    }

    /**
     * @param  list<int>  $targetIds
     * @return array<int, int> target id => option id
     */
    private function actualAnswers(Question $question, array $targetIds): array
    {
        return PersonalAnswer::query()->where('question_id', $question->id)->whereIn('player_id', $targetIds)->pluck('option_id', 'player_id')->all();
    }

    /**
     * Correct tips per eligible player; ties share the rank (1, 1, 3). No coins, no builds.
     *
     * @return list<array{rank: int, name: string, correct: int, answered: int, playerId: int}>
     */
    public function leaderboard(Event $event): array
    {
        $rows = Player::query()
            ->where('event_id', $event->id)
            ->where('eligible', true)
            ->leftJoin('quiz_submissions', 'quiz_submissions.guesser_id', '=', 'players.id')
            ->groupBy('players.id', 'players.name')
            ->orderByRaw('COALESCE(SUM(quiz_submissions.correct_count), 0) DESC')
            ->orderBy('players.name')
            ->get(['players.id', 'players.name', DB::raw('COALESCE(SUM(quiz_submissions.correct_count), 0) as correct'), DB::raw('COUNT(quiz_submissions.id) as answered')]);
        $result = [];
        $k = $this->config->data['quiz']['targetsPerQuestion'];
        foreach ($rows as $i => $row) {
            $prev = $result[$i - 1] ?? null;
            $correct = (int) $row->correct;
            $result[] = [
                'rank' => $prev && $prev['correct'] === $correct ? $prev['rank'] : $i + 1,
                'name' => $row->name,
                'correct' => $correct,
                'answered' => (int) $row->answered * $k,
                'playerId' => (int) $row->id,
            ];
        }

        return $result;
    }
}
