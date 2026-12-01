<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Race;
use App\Models\RaceResult;
use App\Services\CoinLedger;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class RaceTest extends GameTestCase
{
    private array $players;

    private array $tokens = [];

    private string $admin;

    protected function setUp(): void
    {
        parent::setUp();
        config(['chicken.service_secret' => 'test-secret']);
        $this->players = $this->playersWithQuestionnaires(5);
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

    private function openLobbyAndReady(array $indexes): void
    {
        $this->admin('POST', '/api/admin/event/open-lobby')->assertOk();
        foreach ($indexes as $i) {
            $this->as($this->tokens[$i])->putJson('/api/lobby/ready', ['ready' => true])->assertOk();
        }
    }

    private function fakeGameServer(int $status = 200): void
    {
        Http::fake(['*/internal/races*' => Http::response($status === 200 ? ['created' => true] : ['error' => 'config hash mismatch'], $status)]);
    }

    public function test_ready_locks_quiz_and_shop_until_unready(): void
    {
        app(CoinLedger::class)->book($this->players[0]->refresh(), 500, 'test', 't', 'test:1');
        $this->as($this->tokens[0])->putJson('/api/lobby/ready', ['ready' => true])->assertStatus(409); // lobby not open yet
        $this->openLobbyAndReady([0]);
        $this->as($this->tokens[0])->getJson('/api/lobby')->assertJson(['ready' => true, 'readyCount' => 1]);
        $this->as($this->tokens[0])->postJson('/api/shop/buy', ['itemId' => 'egg', 'quantity' => 1, 'key' => (string) Str::uuid()])->assertStatus(409);
        $q = $this->as($this->tokens[0])->getJson('/api/quiz')->json('rounds.0.questions.0');
        $guesses = array_map(fn ($t) => ['assignmentId' => $t['assignmentId'], 'optionId' => $q['options'][0]['id']], $q['targets']);
        $this->as($this->tokens[0])->postJson("/api/quiz/questions/{$q['id']}/submit", ['guesses' => $guesses])->assertStatus(409);
        $this->as($this->tokens[0])->putJson('/api/lobby/ready', ['ready' => false])->assertOk();
        $this->as($this->tokens[0])->postJson('/api/shop/buy', ['itemId' => 'egg', 'quantity' => 1, 'key' => (string) Str::uuid()])->assertOk();
    }

    public function test_start_freezes_builds_into_a_snapshot_and_hands_it_to_the_game_server(): void
    {
        app(CoinLedger::class)->book($this->players[1]->refresh(), 2000, 'test', 't', 'test:2');
        $this->as($this->tokens[1])->postJson('/api/shop/buy', ['itemId' => 'turbo_shoes', 'quantity' => 1, 'key' => (string) Str::uuid()]);
        $this->as($this->tokens[1])->putJson('/api/equipment/legs', ['itemId' => 'turbo_shoes']);
        $this->as($this->tokens[1])->postJson('/api/shop/buy', ['itemId' => 'egg', 'quantity' => 2, 'key' => (string) Str::uuid()]);
        $this->as($this->tokens[1])->postJson('/api/training/speed/upgrade', ['key' => (string) Str::uuid()]);
        $this->admin('POST', '/api/admin/event/open-lobby')->assertOk();
        $this->admin('POST', '/api/admin/race/start')->assertStatus(409); // nobody ready
        foreach ([1, 2] as $i) {
            $this->as($this->tokens[$i])->putJson('/api/lobby/ready', ['ready' => true])->assertOk();
        }
        $this->fakeGameServer();

        $this->admin('POST', '/api/admin/race/start')->assertOk()->assertJsonPath('race.status', 'running')->assertJsonPath('race.participants', 2);
        $this->assertSame(Event::RACING, $this->event()->state);
        Http::assertSent(function (HttpRequest $r) {
            $data = json_decode($r->body(), true);
            $entry = collect($data['entries'])->firstWhere('id', 'p'.$this->players[1]->id);

            return $r->hasHeader('Authorization', 'Bearer test-secret')
                && str_ends_with($r->url(), '/internal/races')
                && $data['raceId'] === 'race-1'
                && strlen($data['configHash']) === 64
                && $entry['loadout']['equipped'] === ['turbo_shoes']
                && $entry['loadout']['training']['speed'] === 1
                && $entry['inventory']['egg'] === 2
                && $entry['appearance']['equipment'] === ['turbo_shoes']
                // A chicken without training or items must still send JSON objects, not [] (game server schema).
                && str_contains($r->body(), '"loadout":{"training":{},"equipped":[]},"inventory":{}');
        });
        // Builds are frozen now, even after unready attempts.
        $this->as($this->tokens[1])->putJson('/api/lobby/ready', ['ready' => false])->assertStatus(409);
        $this->as($this->tokens[1])->putJson('/api/equipment/legs', ['itemId' => null])->assertStatus(409);
    }

    public function test_a_rejected_handshake_returns_to_the_lobby(): void
    {
        $this->openLobbyAndReady([0]);
        $this->fakeGameServer(409);
        $this->admin('POST', '/api/admin/race/start')->assertStatus(409);
        $this->assertSame(Event::LOBBY, $this->event()->state);
        $this->assertSame(Race::FAILED, Race::query()->first()->status);
    }

    public function test_participants_get_a_signed_ticket_others_watch(): void
    {
        $this->openLobbyAndReady([0]);
        $this->fakeGameServer();
        $this->admin('POST', '/api/admin/race/start')->assertOk();
        $mine = $this->as($this->tokens[0])->getJson('/api/race/current')->assertOk()->json();
        $this->assertTrue($mine['participant']);
        [$body, $sig] = explode('.', $mine['ticket']);
        $expected = rtrim(strtr(base64_encode(hash_hmac('sha256', $body, 'test-secret', true)), '+/', '-_'), '=');
        $this->assertSame($expected, $sig);
        $claims = json_decode(base64_decode(strtr($body, '-_', '+/')), true);
        $this->assertSame(['v' => 1, 'pid' => 'p'.$this->players[0]->id, 'race' => 'race-1', 'spectator' => false], array_intersect_key($claims, array_flip(['v', 'pid', 'race', 'spectator'])));
        $other = $this->as($this->tokens[3])->getJson('/api/race/current')->json();
        $this->assertFalse($other['participant']);
        $this->assertTrue(json_decode(base64_decode(strtr(explode('.', $other['ticket'])[0], '-_', '+/')), true)['spectator']);
    }

    public function test_a_finished_race_can_be_discarded_and_restarted_with_the_same_builds(): void
    {
        $this->openLobbyAndReady([0, 1]);
        $this->fakeGameServer();
        $this->admin('POST', '/api/admin/race/start')->assertOk();
        [$a, $b] = $this->players;
        $standings = [
            ['id' => "p{$a->id}", 'rank' => 1, 'status' => 'dnf', 'finishMs' => null, 'checkpoint' => 0, 'progress' => 0, 'deaths' => 0, 'hitsDealt' => 0, 'hitsTaken' => 0],
            ['id' => "p{$b->id}", 'rank' => 2, 'status' => 'dnf', 'finishMs' => null, 'checkpoint' => 0, 'progress' => 0, 'deaths' => 0, 'hitsDealt' => 0, 'hitsTaken' => 0],
        ];
        $this->flushHeaders();
        $this->withHeader('Authorization', 'Bearer test-secret')->postJson('/api/internal/races/race-1/results', ['standings' => $standings])->assertOk();
        $this->assertSame(Event::FINISHED, $this->event()->state);

        $this->admin('POST', '/api/admin/race/discard')->assertOk();
        $this->assertSame(Event::RACING, $this->event()->state);
        $this->assertSame(Race::ABORTED, Race::query()->find(1)->status);
        // Discarding twice or publishing the discarded result is not possible.
        $this->admin('POST', '/api/admin/race/discard')->assertStatus(409);
        $this->admin('POST', '/api/admin/race/publish')->assertStatus(409);

        $this->admin('POST', '/api/admin/race/restart')->assertOk();
        $fresh = Race::query()->latest('id')->first();
        $this->assertSame(1, $fresh->restart_of);
        $this->assertSame(2, $fresh->entries()->count());
    }

    public function test_results_are_ingested_once_and_published_by_the_admin(): void
    {
        $this->openLobbyAndReady([0, 1]);
        $this->fakeGameServer();
        $this->admin('POST', '/api/admin/race/start')->assertOk();
        [$a, $b] = $this->players;
        $standings = [
            ['id' => "p{$b->id}", 'rank' => 1, 'status' => 'finished', 'finishMs' => 61234.5, 'checkpoint' => 4, 'progress' => 5683, 'deaths' => 1, 'hitsDealt' => 2, 'hitsTaken' => 0],
            ['id' => "p{$a->id}", 'rank' => 2, 'status' => 'dnf', 'finishMs' => null, 'checkpoint' => 2, 'progress' => 2400, 'deaths' => 4, 'hitsDealt' => 0, 'hitsTaken' => 2],
        ];
        $this->flushHeaders();
        $this->postJson('/api/internal/races/race-1/results', ['standings' => $standings])->assertStatus(401);
        $this->withHeader('Authorization', 'Bearer test-secret')->postJson('/api/internal/races/race-1/results', ['standings' => $standings])->assertOk();
        $this->withHeader('Authorization', 'Bearer test-secret')->postJson('/api/internal/races/race-1/results', ['standings' => $standings])->assertOk();
        $this->assertSame(2, RaceResult::query()->count());
        $this->assertSame(Event::FINISHED, $this->event()->state);

        $this->as($this->tokens[0])->getJson('/api/results')->assertJson(['published' => false]);
        $this->admin('POST', '/api/admin/race/publish')->assertOk();
        $results = $this->as($this->tokens[0])->getJson('/api/results')->assertJson(['published' => true])->json('results');
        $this->assertSame([[1, 'finished', 61235], [2, 'dnf', null]], array_map(fn ($r) => [$r['rank'], $r['status'], $r['finishMs']], $results));
    }

    public function test_the_chronicle_opens_with_the_results_and_names_the_golden_chicken(): void
    {
        $this->openLobbyAndReady([0, 1]);
        $this->fakeGameServer();
        $this->admin('POST', '/api/admin/race/start')->assertOk();
        [$a, $b] = $this->players;
        $standings = [
            ['id' => "p{$b->id}", 'rank' => 1, 'status' => 'finished', 'finishMs' => 61234.5, 'checkpoint' => 4, 'progress' => 5683, 'deaths' => 1, 'hitsDealt' => 2, 'hitsTaken' => 0],
            ['id' => "p{$a->id}", 'rank' => 2, 'status' => 'dnf', 'finishMs' => null, 'checkpoint' => 2, 'progress' => 2400, 'deaths' => 4, 'hitsDealt' => 0, 'hitsTaken' => 2],
        ];
        $this->flushHeaders();
        $this->withHeader('Authorization', 'Bearer test-secret')->postJson('/api/internal/races/race-1/results', ['standings' => $standings])->assertOk();
        $this->as($this->tokens[0])->getJson('/api/chronicle')->assertJson(['published' => false]);
        $this->admin('POST', '/api/admin/race/publish')->assertOk();

        $c = $this->as($this->tokens[0])->getJson('/api/chronicle')->assertOk()->json();
        $awards = collect($c['awards'])->keyBy('id');
        $this->assertSame([$b->name], array_column($awards['golden']['winners'], 'name'));
        $this->assertSame([$a->name], array_column($awards['scrambled']['winners'], 'name'));
        $this->assertSame([$b->name], array_column($awards['brawler']['winners'], 'name'));
        $this->assertSame($a->name, $c['me']['name']);
        $this->assertNull($c['me']['place']);
        $this->assertSame(4, $c['me']['deaths']);
        $this->assertContains('Rührei-Huhn', $c['me']['titles']);
    }

    /** An unknown id (e.g. deleted meanwhile) is skipped; it must not keep the whole result from arriving. */
    public function test_unknown_participants_in_results_are_skipped(): void
    {
        $this->openLobbyAndReady([0]);
        $this->fakeGameServer();
        $this->admin('POST', '/api/admin/race/start');
        $this->withHeader('Authorization', 'Bearer test-secret')->postJson('/api/internal/races/race-1/results', ['standings' => [
            ['id' => 'p999', 'rank' => 1, 'status' => 'finished', 'finishMs' => 1, 'checkpoint' => 4, 'progress' => 1, 'deaths' => 0, 'hitsDealt' => 0, 'hitsTaken' => 0],
        ]])->assertOk();
        $this->assertSame(0, RaceResult::query()->count());
        $this->assertSame(Event::FINISHED, $this->event()->state);
    }

    public function test_abort_then_restart_with_the_same_snapshot_or_back_to_the_lobby(): void
    {
        $this->openLobbyAndReady([0, 1]);
        $this->fakeGameServer();
        $this->admin('POST', '/api/admin/race/start')->assertOk();
        $this->admin('POST', '/api/admin/race/abort', ['reason' => 'Server hängt'])->assertOk()->assertJsonPath('race.status', 'aborted');
        $this->admin('POST', '/api/admin/race/restart')->assertOk()->assertJsonPath('race.status', 'running')->assertJsonPath('race.participants', 2);
        $this->assertSame(Race::query()->find(1)->entries()->pluck('snapshot')->all(), Race::query()->find(2)->entries()->pluck('snapshot')->all());
        $this->admin('POST', '/api/admin/race/abort')->assertOk();
        $this->admin('POST', '/api/admin/race/back-to-lobby')->assertOk();
        $this->assertSame(Event::LOBBY, $this->event()->state);
    }
}
