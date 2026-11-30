<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Player;
use App\Models\Race;
use App\Models\RaceResult;
use App\Services\CoinLedger;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

/** Admin editing players (coins, name, build) and spontaneous fun races. */
class AdminExtrasTest extends GameTestCase
{
    private array $players;

    private array $tokens = [];

    private string $admin;

    protected function setUp(): void
    {
        parent::setUp();
        config(['chicken.service_secret' => 'test-secret']);
        $this->players = $this->playersWithQuestionnaires(4);
        $this->startQuizWithAllRoundsOpen();
        foreach ($this->players as $i => $p) {
            $this->tokens[$i] = $this->loginAs($p);
        }
        $this->admin = $this->adminLogin();
    }

    private function admin(string $method, string $uri, array $body = [])
    {
        $this->flushHeaders();

        return $this->withUnencryptedCookie('cr_admin', $this->admin)->json($method, $uri, $body);
    }

    public function test_admin_sets_coins_as_a_ledger_correction_and_renames(): void
    {
        $p = $this->players[0];
        $this->admin('PUT', "/api/admin/players/{$p->id}", ['coins' => 1500])->assertOk();
        $this->assertSame(1500, $p->refresh()->coins_cached);
        $this->admin('PUT', "/api/admin/players/{$p->id}", ['coins' => 200])->assertOk();
        $this->assertSame(200, $p->refresh()->coins_cached);
        $this->assertDatabaseHas('coin_ledger', ['player_id' => $p->id, 'reason' => 'admin_adjust', 'delta' => -1300]);
        $this->admin('PUT', "/api/admin/players/{$p->id}", ['coins' => -5])->assertStatus(422);

        $this->admin('PUT', "/api/admin/players/{$p->id}", ['name' => 'Neuer Name'])->assertOk();
        $this->assertSame('Neuer Name', $p->refresh()->name);
        $this->admin('PUT', "/api/admin/players/{$p->id}", ['name' => $this->players[1]->name])->assertStatus(422);
    }

    public function test_reset_build_refunds_items_and_training_at_the_price_paid(): void
    {
        $p = $this->players[0];
        app(CoinLedger::class)->book($p->refresh(), 2000, 'test', 't', 'test:1');
        $this->as($this->tokens[0])->postJson('/api/shop/buy', ['itemId' => 'turbo_shoes', 'quantity' => 1, 'key' => (string) Str::uuid()])->assertOk();
        $this->as($this->tokens[0])->putJson('/api/equipment/legs', ['itemId' => 'turbo_shoes'])->assertOk();
        $this->as($this->tokens[0])->postJson('/api/shop/buy', ['itemId' => 'egg', 'quantity' => 2, 'key' => (string) Str::uuid()])->assertOk();
        $this->as($this->tokens[0])->postJson('/api/training/jump/upgrade', ['key' => (string) Str::uuid()])->assertOk();
        $this->assertSame(2000 - 900 - 200 - 40, $p->refresh()->coins_cached);

        $this->admin('GET', "/api/admin/players/{$p->id}")->assertOk()->assertJsonPath('training.jump', 1)->assertJsonPath('equipment.legs', 'turbo_shoes');
        $this->admin('POST', "/api/admin/players/{$p->id}/reset-build")->assertOk();
        $this->assertSame(2000, $p->refresh()->coins_cached);
        $this->admin('GET', "/api/admin/players/{$p->id}")->assertJsonPath('training.jump', 0)->assertJsonPath('inventory', []);
    }

    public function test_players_in_a_race_cannot_be_deleted_and_unknown_results_do_not_block(): void
    {
        $guest = Player::create(['event_id' => $this->event()->id, 'name' => 'Gast', 'normalized_name' => 'gast']);
        $this->admin('POST', '/api/admin/fun-race/open')->assertOk();
        $this->as($this->loginAs($guest))->postJson('/api/fun-race', ['join' => true])->assertOk();
        $this->as($this->tokens[0])->postJson('/api/fun-race', ['join' => true])->assertOk();
        $this->admin('DELETE', "/api/admin/players/{$guest->id}")->assertStatus(409);
        $this->admin('POST', "/api/admin/players/{$guest->id}/reset-build")->assertStatus(409);
        Http::fake(['*/internal/races*' => Http::response(['created' => true])]);
        $this->admin('POST', '/api/admin/fun-race/start')->assertOk();
        $race = Race::query()->where('kind', Race::FUN)->firstOrFail();
        $standings = [
            ['id' => 'p999', 'rank' => 1, 'status' => 'finished', 'finishMs' => 1000, 'checkpoint' => 1, 'progress' => 1, 'deaths' => 0, 'hitsDealt' => 0, 'hitsTaken' => 0],
            ['id' => "p{$this->players[0]->id}", 'rank' => 2, 'status' => 'finished', 'finishMs' => 2000, 'checkpoint' => 1, 'progress' => 1, 'deaths' => 0, 'hitsDealt' => 0, 'hitsTaken' => 0],
        ];
        $this->flushHeaders();
        $this->withHeader('Authorization', 'Bearer test-secret')->postJson("/api/internal/races/{$race->gameId()}/results", ['standings' => $standings])->assertOk();
        $this->assertSame(Race::FINISHED, $race->refresh()->status);
        $this->assertSame(1, RaceResult::query()->where('race_id', $race->id)->count());
    }

    public function test_fun_and_event_races_never_overlap(): void
    {
        $this->admin('POST', '/api/admin/event/open-lobby')->assertOk();
        $this->admin('POST', '/api/admin/fun-race/open')->assertOk();
        $this->as($this->tokens[0])->postJson('/api/fun-race', ['join' => true])->assertOk();
        $this->as($this->tokens[1])->putJson('/api/lobby/ready', ['ready' => true])->assertOk();
        Http::fake(['*/internal/races*' => Http::response(['created' => true])]);
        // Starting the event race closes the open sign-up …
        $this->admin('POST', '/api/admin/race/start')->assertOk()->assertJsonPath('fun', null);
        // … and no fun race can open or start while it runs.
        $this->admin('POST', '/api/admin/fun-race/open')->assertStatus(409);
    }

    public function test_fun_race_signup_start_and_results_do_not_touch_the_event(): void
    {
        [$a, $b] = $this->players;
        $this->as($this->tokens[0])->postJson('/api/fun-race', ['join' => true])->assertStatus(409); // nothing open
        $this->admin('POST', '/api/admin/fun-race/open', ['levelId' => 'stall'])->assertOk()->assertJsonPath('fun.status', 'signup');
        $this->admin('POST', '/api/admin/fun-race/open')->assertStatus(409); // only one at a time
        $this->admin('POST', '/api/admin/fun-race/start')->assertStatus(409); // nobody joined
        $this->getJson('/api/event')->assertJsonPath('funRace.status', 'signup');

        $this->as($this->tokens[0])->postJson('/api/fun-race', ['join' => true])->assertOk()->assertJsonPath('fun.joined', true);
        $this->as($this->tokens[1])->postJson('/api/fun-race', ['join' => true])->assertOk()->assertJsonPath('fun.count', 2);
        $this->as($this->tokens[1])->postJson('/api/fun-race', ['join' => false])->assertOk()->assertJsonPath('fun.joined', false);
        $this->as($this->tokens[1])->postJson('/api/fun-race', ['join' => true])->assertOk();

        Http::fake(['*/internal/races*' => Http::response(['created' => true])]);
        $this->admin('POST', '/api/admin/fun-race/start')->assertOk()->assertJsonPath('fun.status', 'running');
        Http::assertSent(fn (HttpRequest $r) => str_ends_with($r->url(), '/internal/races') && $r['levelId'] === 'stall' && count($r['entries']) === 2);
        $race = Race::query()->where('kind', Race::FUN)->firstOrFail();

        // Participants get a player ticket, others watch; the event's own race is untouched.
        $this->as($this->tokens[0])->getJson('/api/race/current')->assertJsonPath('participant', true)->assertJsonPath('race.id', $race->gameId());
        $this->as($this->tokens[2])->getJson('/api/race/current')->assertJsonPath('participant', false);
        $this->assertSame(Event::QUIZ, $this->event()->state);

        $standings = [
            ['id' => "p{$b->id}", 'rank' => 1, 'status' => 'finished', 'finishMs' => 30000, 'checkpoint' => 3, 'progress' => 100, 'deaths' => 0, 'hitsDealt' => 0, 'hitsTaken' => 0],
            ['id' => "p{$a->id}", 'rank' => 2, 'status' => 'finished', 'finishMs' => 31000, 'checkpoint' => 3, 'progress' => 100, 'deaths' => 1, 'hitsDealt' => 0, 'hitsTaken' => 0],
        ];
        $this->flushHeaders();
        $this->withHeader('Authorization', 'Bearer test-secret')->postJson("/api/internal/races/{$race->gameId()}/results", ['standings' => $standings])->assertOk();
        $this->assertSame(2, RaceResult::query()->where('race_id', $race->id)->count());
        $this->assertSame(Event::QUIZ, $this->event()->state);
        $this->admin('GET', '/api/admin/overview')->assertJsonPath('fun', null)->assertJsonPath('lastFun.results.0.playerId', $b->id);
        // A new one can be opened right away.
        $this->admin('POST', '/api/admin/fun-race/open')->assertOk();
        $this->admin('POST', '/api/admin/fun-race/cancel')->assertOk()->assertJsonPath('fun', null);
    }

    public function test_reset_returns_to_setup_and_keeps_questions_and_optionally_the_participants(): void
    {
        $this->as($this->tokens[0])->postJson('/api/shop/buy', ['itemId' => 'egg', 'quantity' => 1, 'key' => (string) Str::uuid()]);
        $this->admin('POST', '/api/admin/event/reset', ['confirm' => 'ja', 'keepPlayers' => true])->assertStatus(422);

        $this->admin('POST', '/api/admin/event/reset', ['confirm' => 'ZURÜCKSETZEN', 'keepPlayers' => true])->assertOk();
        $event = $this->event();
        $this->assertSame(Event::SETUP, $event->state);
        $this->assertNull($event->roster_frozen_at);
        $this->assertSame(10, $event->questions()->count());
        $this->assertSame(4, $event->players()->count());
        $this->assertSame(0, $event->players()->whereNotNull('claimed_at')->count());
        $this->assertSame(0, $event->players()->whereNotNull('questionnaire_submitted_at')->count());
        foreach (['personal_answers', 'quiz_assignments', 'coin_ledger', 'inventory', 'player_sessions', 'races'] as $table) {
            $this->assertSame(0, \Illuminate\Support\Facades\DB::table($table)->count(), $table);
        }
        // Old logins no longer work: the browser is back at the egg nest.
        $this->as($this->tokens[0])->getJson('/api/session')->assertJson(['player' => null]);

        $this->admin('POST', '/api/admin/event/reset', ['confirm' => 'ZURÜCKSETZEN', 'keepPlayers' => false])->assertOk();
        $this->assertSame(0, $this->event()->players()->count());
        $this->assertSame(10, $this->event()->questions()->count());
    }
}
