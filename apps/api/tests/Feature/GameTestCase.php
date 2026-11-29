<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\PersonalAnswer;
use App\Models\Player;
use App\Services\EventSetup;
use App\Services\QuizService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

abstract class GameTestCase extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        // JSON test requests only carry cookies with credentials enabled.
        $this->withCredentials();
    }

    protected function event(): Event
    {
        return app(EventSetup::class)->current()->refresh();
    }

    /** Players with deterministic questionnaire answers (player i answers option (i + q) % 4). */
    protected function playersWithQuestionnaires(int $n, bool $openEvent = true): array
    {
        $event = $this->event();
        $questions = $event->questions()->with('options')->get();
        $players = [];
        for ($i = 0; $i < $n; $i++) {
            $p = Player::create(['event_id' => $event->id, 'name' => "Huhn {$i}", 'normalized_name' => "huhn {$i}", 'questionnaire_submitted_at' => now()]);
            foreach ($questions as $q => $question) {
                PersonalAnswer::create(['player_id' => $p->id, 'question_id' => $question->id, 'option_id' => $question->options[($i + $q) % 4]->id]);
            }
            $players[] = $p;
        }
        if ($openEvent) {
            $event->update(['state' => Event::QUESTIONNAIRE]);
        }

        return $players;
    }

    protected function startQuizWithAllRoundsOpen(): void
    {
        app(QuizService::class)->freezeAndAssign($this->event());
        $this->event()->rounds()->update(['override_state' => 'open']);
    }

    protected function loginAs(Player $player): string
    {
        $response = $this->postJson('/api/session/claim', ['playerId' => $player->id])->assertOk();

        return $response->getCookie('cr_player', false)->getValue();
    }

    protected function as(string $token): static
    {
        $this->flushHeaders();

        return $this->withUnencryptedCookie('cr_player', $token);
    }

    protected function adminLogin(): string
    {
        config(['chicken.admin_password' => 'secret']);

        return $this->postJson('/api/admin/login', ['password' => 'secret'])->assertOk()->getCookie('cr_admin', false)->getValue();
    }
}
