<?php

namespace Tests\Feature;

/** The stall: every hatched chicken with its look, nothing private; story moments seen once per player. */
class CoopTest extends GameTestCase
{
    public function test_coop_lists_hatched_chickens_without_private_data(): void
    {
        $players = $this->playersWithQuestionnaires(3);
        $token = $this->loginAs($players[0]);
        $this->loginAs($players[1]);
        $this->as($token)->putJson('/api/chicken', ['chickenName' => 'Cluck Norris', 'color' => 'brown', 'hair' => 'mohawk'])->assertOk();

        $res = $this->as($token)->getJson('/api/coop')->assertOk();
        $list = $res->json('players');
        $this->assertCount(2, $list, 'only chickens whose name was claimed');
        $mine = collect($list)->firstWhere('me', true);
        $this->assertSame('Cluck Norris', $mine['chickenName']);
        $this->assertSame(['id', 'name', 'chickenName', 'color', 'hair', 'ready', 'rank', 'correct', 'me'], array_keys($mine));
        $this->assertStringNotContainsString('coins', $res->getContent());
        $this->assertStringNotContainsString('equipment', $res->getContent());
    }

    public function test_seen_keys_are_stored_once_and_returned_with_the_session(): void
    {
        $players = $this->playersWithQuestionnaires(1);
        $token = $this->loginAs($players[0]);
        $this->as($token)->postJson('/api/me/seen', ['key' => 'legend'])->assertOk();
        $this->as($token)->postJson('/api/me/seen', ['key' => 'legend'])->assertOk()->assertJson(['seen' => ['legend']]);
        $this->as($token)->postJson('/api/me/seen', ['key' => 'Not Allowed!'])->assertStatus(422);
        $this->as($token)->getJson('/api/session')->assertJsonPath('player.seen', ['legend'])->assertJsonStructure(['player' => ['chicken' => ['chickenName', 'color', 'hair']]]);
    }
}
