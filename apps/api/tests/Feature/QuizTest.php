<?php

namespace Tests\Feature;

use App\Models\CoinLedgerEntry;
use App\Models\PersonalAnswer;
use App\Models\Player;
use App\Services\GameConflict;
use App\Services\QuizService;

class QuizTest extends GameTestCase
{
    /** Answers every question of the player: `$correctPerQuestion(qIndex)` of the three tips right. */
    private function playAll(string $token, callable $correctPerQuestion): void
    {
        $rounds = $this->as($token)->getJson('/api/quiz')->assertOk()->json('rounds');
        $q = 0;
        foreach ($rounds as $round) {
            foreach ($round['questions'] as $question) {
                $want = $correctPerQuestion($q++);
                $guesses = [];
                foreach ($question['targets'] as $i => $target) {
                    $player = Player::query()->where('name', $target['name'])->first();
                    $actual = PersonalAnswer::query()->where('player_id', $player->id)->where('question_id', $question['id'])->value('option_id');
                    $wrong = collect($question['options'])->firstWhere(fn ($o) => $o['id'] !== $actual)['id'];
                    $guesses[] = ['assignmentId' => $target['assignmentId'], 'optionId' => $i < $want ? $actual : $wrong];
                }
                $this->as($token)->postJson("/api/quiz/questions/{$question['id']}/submit", ['guesses' => $guesses])->assertOk();
            }
        }
    }

    public function test_budget_is_exactly_1000_2500_4000_for_0_15_30_correct_tips(): void
    {
        [$a, $b, $c] = $this->playersWithQuestionnaires(6);
        $this->startQuizWithAllRoundsOpen();
        $this->playAll($this->loginAs($a), fn () => 0);
        $this->playAll($this->loginAs($b), fn ($q) => $q < 5 ? 3 : 0);
        $this->playAll($this->loginAs($c), fn () => 3);
        $this->assertSame([1000, 2500, 4000], [$a->refresh()->coins_cached, $b->refresh()->coins_cached, $c->refresh()->coins_cached]);
        $this->assertSame(4000, (int) CoinLedgerEntry::query()->where('player_id', $c->id)->sum('delta'));
    }

    public function test_real_answers_are_hidden_until_submission_and_retries_never_pay_twice(): void
    {
        [$a] = $this->playersWithQuestionnaires(5);
        $this->startQuizWithAllRoundsOpen();
        $token = $this->loginAs($a);
        $question = $this->as($token)->getJson('/api/quiz')->json('rounds.0.questions.0');
        foreach ($question['targets'] as $t) {
            $this->assertArrayNotHasKey('actual', $t);
        }
        $guesses = array_map(fn ($t) => ['assignmentId' => $t['assignmentId'], 'optionId' => $question['options'][0]['id']], $question['targets']);
        $first = $this->as($token)->postJson("/api/quiz/questions/{$question['id']}/submit", ['guesses' => $guesses])->assertOk()->json();
        $second = $this->as($token)->postJson("/api/quiz/questions/{$question['id']}/submit", ['guesses' => $guesses])->assertOk()->json();
        $this->assertTrue($first['fresh']);
        $this->assertFalse($second['fresh']);
        $this->assertSame($first['balance'], $second['balance']);
        $this->assertArrayHasKey('actual', $first['targets'][0]);
        $this->assertSame($first['correctCount'] * 100, $a->refresh()->coins_cached);
    }

    public function test_guesses_must_target_own_assignments_with_valid_options(): void
    {
        [$a, $b] = $this->playersWithQuestionnaires(5);
        $this->startQuizWithAllRoundsOpen();
        $tokenA = $this->loginAs($a);
        $tokenB = $this->loginAs($b);
        $qa = $this->as($tokenA)->getJson('/api/quiz')->json('rounds.0.questions.0');
        $qb = $this->as($tokenB)->getJson('/api/quiz')->json('rounds.0.questions.0');
        $foreign = array_map(fn ($t) => ['assignmentId' => $t['assignmentId'], 'optionId' => $qa['options'][0]['id']], $qb['targets']);
        $this->as($tokenA)->postJson("/api/quiz/questions/{$qa['id']}/submit", ['guesses' => $foreign])->assertStatus(422);
        $two = array_slice(array_map(fn ($t) => ['assignmentId' => $t['assignmentId'], 'optionId' => $qa['options'][0]['id']], $qa['targets']), 0, 2);
        $this->as($tokenA)->postJson("/api/quiz/questions/{$qa['id']}/submit", ['guesses' => $two])->assertStatus(422);
    }

    public function test_closed_rounds_cannot_be_answered_and_open_ones_can_be_caught_up(): void
    {
        [$a] = $this->playersWithQuestionnaires(5);
        app(QuizService::class)->freezeAndAssign($this->event());
        $this->event()->rounds()->update(['opens_at' => now()->addHour()]);
        $this->event()->rounds()->where('index', 1)->update(['opens_at' => now()->subHours(3)]);
        $token = $this->loginAs($a);
        $rounds = $this->as($token)->getJson('/api/quiz')->json('rounds');
        $this->assertTrue($rounds[0]['open']);
        $this->assertFalse($rounds[1]['open']);
        $this->assertArrayNotHasKey('targets', $rounds[1]['questions'][0]);
        $q2 = $rounds[1]['questions'][0];
        $this->as($token)->postJson("/api/quiz/questions/{$q2['id']}/submit", ['guesses' => [['assignmentId' => 1, 'optionId' => 1]]])->assertStatus(409);
    }

    public function test_players_without_questionnaire_at_freeze_are_not_in_the_quiz(): void
    {
        $this->playersWithQuestionnaires(4);
        $late = Player::create(['event_id' => $this->event()->id, 'name' => 'Spät', 'normalized_name' => 'spät']);
        $this->startQuizWithAllRoundsOpen();
        $this->assertFalse($late->refresh()->eligible);
        $token = $this->loginAs($late);
        $q = $this->as($token)->getJson('/api/quiz')->json('rounds.0.questions.0');
        $this->assertSame([], $q['targets']);
    }

    public function test_quiz_needs_four_complete_questionnaires(): void
    {
        $this->playersWithQuestionnaires(3);
        $this->expectException(GameConflict::class);
        app(QuizService::class)->freezeAndAssign($this->event());
    }

    public function test_leaderboard_shares_ranks_on_ties_and_shows_no_coins(): void
    {
        [$a, $b, $c] = $this->playersWithQuestionnaires(5);
        $this->startQuizWithAllRoundsOpen();
        $this->playAll($tokenA = $this->loginAs($a), fn () => 2);
        $this->playAll($this->loginAs($b), fn () => 2);
        $this->playAll($this->loginAs($c), fn () => 1);
        $entries = $this->as($tokenA)->getJson('/api/leaderboard/quiz')->assertOk()->json('entries');
        $this->assertSame([1, 1, 3], array_column(array_slice($entries, 0, 3), 'rank'));
        $this->assertSame([20, 20, 10], array_column(array_slice($entries, 0, 3), 'correct'));
        $this->assertArrayNotHasKey('coins', $entries[0]);
        $this->assertTrue(collect($entries)->firstWhere('name', 'Huhn 0')['me']);
    }
}
