<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Player;
use App\Services\CoinLedger;
use Illuminate\Support\Str;

class ShopTest extends GameTestCase
{
    private string $token;

    private Player $player;

    protected function setUp(): void
    {
        parent::setUp();
        [$this->player] = $this->playersWithQuestionnaires(1);
        $this->token = $this->loginAs($this->player);
    }

    private function giveCoins(int $amount): void
    {
        app(CoinLedger::class)->book($this->player->refresh(), $amount, 'test', 'test', 'test:'.Str::uuid());
    }

    private function send(string $uri, array $body = [])
    {
        return $this->as($this->token)->postJson($uri, $body + ['key' => (string) Str::uuid()]);
    }

    public function test_buying_costs_exactly_the_catalog_price_and_never_goes_negative(): void
    {
        $this->giveCoins(1100);
        $this->send('/api/shop/buy', ['itemId' => 'turbo_shoes', 'quantity' => 1])->assertOk()->assertJson(['coins' => 200]);
        $this->send('/api/shop/buy', ['itemId' => 'mountain_boots', 'quantity' => 1])->assertStatus(409);
        $this->send('/api/shop/buy', ['itemId' => 'egg', 'quantity' => 2])->assertOk()->assertJson(['coins' => 0]);
        $this->send('/api/shop/buy', ['itemId' => 'egg', 'quantity' => 1])->assertStatus(409);
        $this->assertSame(0, $this->player->refresh()->coins_cached);
    }

    public function test_client_cannot_choose_the_price_or_unknown_items(): void
    {
        $this->giveCoins(1000);
        $this->send('/api/shop/buy', ['itemId' => 'turbo_shoes', 'quantity' => 1, 'price' => 1])->assertOk()->assertJson(['coins' => 100]);
        $this->send('/api/shop/buy', ['itemId' => 'golden_egg', 'quantity' => 1])->assertStatus(422);
    }

    public function test_equipment_once_special_items_in_quantity(): void
    {
        $this->giveCoins(4000);
        $this->send('/api/shop/buy', ['itemId' => 'turbo_shoes', 'quantity' => 1])->assertOk();
        $this->send('/api/shop/buy', ['itemId' => 'turbo_shoes', 'quantity' => 1])->assertStatus(409);
        $this->send('/api/shop/buy', ['itemId' => 'egg', 'quantity' => 5])->assertOk()->assertJsonFragment(['itemId' => 'egg', 'quantity' => 5]);
        $this->send('/api/shop/buy', ['itemId' => 'egg', 'quantity' => 1])->assertStatus(409); // at most 5 of a kind
        // The jump feather has its own limit of three.
        $this->send('/api/shop/buy', ['itemId' => 'angel_feather', 'quantity' => 3])->assertOk();
        $this->send('/api/shop/buy', ['itemId' => 'angel_feather', 'quantity' => 1])->assertStatus(409);
    }

    public function test_a_retried_request_with_the_same_key_is_charged_once(): void
    {
        $this->giveCoins(1000);
        $key = (string) Str::uuid();
        $this->as($this->token)->postJson('/api/shop/buy', ['itemId' => 'egg', 'quantity' => 1, 'key' => $key])->assertOk()->assertJson(['coins' => 900]);
        $this->as($this->token)->postJson('/api/shop/buy', ['itemId' => 'egg', 'quantity' => 1, 'key' => $key])->assertOk()->assertJson(['coins' => 900]);
        $this->as($this->token)->getJson('/api/loadout')->assertJsonFragment(['itemId' => 'egg', 'quantity' => 1]);
    }

    public function test_selling_refunds_the_full_price_and_requires_explicit_unequip(): void
    {
        $this->giveCoins(1000);
        $this->send('/api/shop/buy', ['itemId' => 'turbo_shoes', 'quantity' => 1]);
        $this->as($this->token)->putJson('/api/equipment/legs', ['itemId' => 'turbo_shoes'])->assertOk()->assertJson(['equipment' => ['legs' => 'turbo_shoes']]);
        $this->send('/api/shop/sell', ['itemId' => 'turbo_shoes', 'quantity' => 1])->assertStatus(409);
        $this->send('/api/shop/sell', ['itemId' => 'turbo_shoes', 'quantity' => 1, 'unequip' => true])->assertOk()->assertJson(['coins' => 1000, 'equipment' => []]);
        $this->send('/api/shop/sell', ['itemId' => 'turbo_shoes', 'quantity' => 1])->assertStatus(409);
    }

    public function test_only_owned_items_in_the_matching_slot_can_be_equipped(): void
    {
        $this->giveCoins(2000);
        $this->as($this->token)->putJson('/api/equipment/legs', ['itemId' => 'turbo_shoes'])->assertStatus(409);
        $this->send('/api/shop/buy', ['itemId' => 'turbo_shoes', 'quantity' => 1]);
        $this->send('/api/shop/buy', ['itemId' => 'bunny_slippers', 'quantity' => 1]);
        $this->as($this->token)->putJson('/api/equipment/head', ['itemId' => 'turbo_shoes'])->assertStatus(422);
        $this->as($this->token)->putJson('/api/equipment/legs', ['itemId' => 'turbo_shoes'])->assertOk();
        $this->as($this->token)->putJson('/api/equipment/legs', ['itemId' => 'bunny_slippers'])->assertOk()->assertJson(['equipment' => ['legs' => 'bunny_slippers']]);
        $this->as($this->token)->putJson('/api/equipment/legs', ['itemId' => null])->assertOk()->assertJson(['equipment' => []]);
    }

    public function test_training_follows_the_price_ladder_and_refunds_only_the_last_level(): void
    {
        $this->giveCoins(4000);
        // Speed training costs 2.5× the ladder (60, 90, 120 → 150, 230, 300), rounded to 10 coins.
        foreach ([150, 230, 300] as $i => $price) {
            $this->send('/api/training/speed/upgrade')->assertOk()->assertJson(['training' => ['speed' => $i + 1]]);
        }
        $this->assertSame(4000 - 680, $this->player->refresh()->coins_cached);
        $this->send('/api/training/speed/refund')->assertOk()->assertJson(['training' => ['speed' => 2], 'coins' => 4000 - 380]);
        $this->send('/api/training/agility/upgrade')->assertStatus(422);
        // Jump training costs 0.6× the ladder: all ten levels for 1490.
        for ($i = 0; $i < 10; $i++) {
            $this->send('/api/training/jump/upgrade')->assertOk();
        }
        $this->send('/api/training/jump/upgrade')->assertStatus(409);
        $this->assertSame(4000 - 380 - 1490, $this->player->refresh()->coins_cached);
    }

    public function test_build_is_locked_when_ready_paused_or_after_the_race_started(): void
    {
        $this->giveCoins(1000);
        $this->player->update(['ready_at' => now()]);
        $this->send('/api/shop/buy', ['itemId' => 'egg', 'quantity' => 1])->assertStatus(409);
        $this->player->update(['ready_at' => null]);
        $this->event()->update(['paused_at' => now()]);
        $this->send('/api/training/jump/upgrade')->assertStatus(409);
        $this->event()->update(['paused_at' => null, 'state' => Event::RACING]);
        $this->as($this->token)->putJson('/api/chicken', ['chickenName' => 'X', 'color' => 'gold', 'hair' => 'comb'])->assertStatus(409);
        $this->as($this->token)->getJson('/api/loadout')->assertJsonPath('locked', 'Das Rennen hat begonnen – Ausrüstung ist eingefroren.');
    }

    public function test_chicken_profile_accepts_only_catalog_cosmetics(): void
    {
        $ok = ['chickenName' => '  Cluck   Norris ', 'color' => 'gold', 'hair' => 'mohawk'];
        $this->as($this->token)->putJson('/api/chicken', $ok)->assertOk()->assertJson(['profile' => ['chickenName' => 'Cluck Norris', 'hair' => 'mohawk']]);
        $this->as($this->token)->putJson('/api/chicken', ['color' => 'neon'] + $ok)->assertStatus(422);
        $this->as($this->token)->putJson('/api/chicken', ['hair' => 'afro'] + $ok)->assertStatus(422);
        $this->as($this->token)->putJson('/api/chicken', ['chickenName' => ''] + $ok)->assertStatus(422);
    }
}
