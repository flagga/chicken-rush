<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Player;

class LoginAndQuestionnaireTest extends GameTestCase
{
    private function rosterOf(int $n): array
    {
        $event = $this->event();
        $players = [];
        for ($i = 0; $i < $n; $i++) {
            $players[] = Player::create(['event_id' => $event->id, 'name' => "Huhn {$i}", 'normalized_name' => "huhn {$i}"]);
        }

        return $players;
    }

    public function test_names_can_be_claimed_only_after_the_event_opens(): void
    {
        [$a] = $this->rosterOf(1);
        $this->getJson('/api/roster')->assertJson(['open' => false]);
        $this->postJson('/api/session/claim', ['playerId' => $a->id])->assertStatus(409);
        $this->event()->update(['state' => Event::QUESTIONNAIRE]);
        $this->getJson('/api/roster')->assertJson(['open' => true, 'players' => [['name' => 'Huhn 0', 'claimed' => false]]]);
    }

    public function test_first_claim_wins_same_browser_can_return_admin_can_reset(): void
    {
        [$a] = $this->rosterOf(1);
        $this->event()->update(['state' => Event::QUESTIONNAIRE]);
        $token = $this->loginAs($a);
        $this->as($token)->getJson('/api/me')->assertJson(['player' => ['name' => 'Huhn 0', 'coins' => 0]]);
        $this->as($token)->getJson('/api/session')->assertJson(['player' => ['name' => 'Huhn 0', 'coins' => 0]]);
        $this->as($token)->postJson('/api/session/claim', ['playerId' => $a->id])->assertOk();

        $this->flushHeaders();
        $this->withUnencryptedCookie('cr_player', 'other-browser')->postJson('/api/session/claim', ['playerId' => $a->id])->assertStatus(409);

        $admin = $this->adminLogin();
        $this->withUnencryptedCookie('cr_admin', $admin)->postJson("/api/admin/players/{$a->id}/reset-session")->assertOk();
        $this->as($token)->getJson('/api/me')->assertStatus(401);
        $this->flushHeaders();
        $this->withUnencryptedCookie('cr_player', 'other-browser')->postJson('/api/session/claim', ['playerId' => $a->id])->assertOk();
    }

    public function test_unauthenticated_and_non_json_mutations_are_rejected(): void
    {
        $this->getJson('/api/me')->assertStatus(401);
        $this->getJson('/api/session')->assertOk()->assertExactJson(['player' => null]);
        $this->post('/api/session/claim', ['playerId' => 1])->assertStatus(415);
    }

    public function test_questionnaire_needs_all_answers_once_and_is_then_immutable(): void
    {
        [$a] = $this->rosterOf(1);
        $this->event()->update(['state' => Event::QUESTIONNAIRE]);
        $token = $this->loginAs($a);
        $questions = $this->as($token)->getJson('/api/questionnaire')->assertOk()->json('questions');
        $this->assertCount(10, $questions);
        $answers = array_map(fn ($q) => ['questionId' => $q['id'], 'optionId' => $q['options'][0]['id']], $questions);

        $this->as($token)->postJson('/api/questionnaire', ['answers' => array_slice($answers, 0, 9)])->assertStatus(422);
        $wrong = $answers;
        $wrong[0]['optionId'] = $questions[1]['options'][0]['id'];
        $this->as($token)->postJson('/api/questionnaire', ['answers' => $wrong])->assertStatus(422);

        $this->as($token)->postJson('/api/questionnaire', ['answers' => $answers])->assertOk();
        $this->as($token)->postJson('/api/questionnaire', ['answers' => $answers])->assertStatus(409);
        $this->as($token)->getJson('/api/questionnaire')->assertJson(['submitted' => true]);
    }

    public function test_admin_endpoints_need_the_admin_password(): void
    {
        $this->getJson('/api/admin/overview')->assertStatus(401);
        config(['chicken.admin_password' => 'secret']);
        $this->postJson('/api/admin/login', ['password' => 'wrong'])->assertStatus(401);
        $admin = $this->adminLogin();
        $this->withUnencryptedCookie('cr_admin', $admin)->postJson('/api/admin/players', ['names' => "Anna\nBert\n anna \n\nCarla"])
            ->assertOk()->assertJsonCount(3, 'players');
    }

    public function test_questions_are_locked_once_the_event_is_open(): void
    {
        $admin = $this->adminLogin();
        $payload = ['questions' => array_fill(0, 10, ['prompt' => 'Frage?', 'options' => ['A', 'B', 'C', 'D']])];
        $this->withUnencryptedCookie('cr_admin', $admin)->putJson('/api/admin/questions', $payload)->assertOk();
        $this->event()->update(['state' => Event::QUESTIONNAIRE]);
        $this->withUnencryptedCookie('cr_admin', $admin)->putJson('/api/admin/questions', $payload)->assertStatus(409);
    }
}
