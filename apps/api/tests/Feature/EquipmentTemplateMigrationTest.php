<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class EquipmentTemplateMigrationTest extends GameTestCase
{
    public function test_existing_purchases_move_to_the_renamed_items_and_slots(): void
    {
        [$player] = $this->playersWithQuestionnaires(1);
        // Back to before the equipment templates (000004–000006) and the later migrations (000007 fun races, 000008 wings, 000009 retired items, 000010 story seen).
        $this->artisan('migrate:rollback', ['--step' => 7])->assertSuccessful();
        $now = now();
        DB::table('inventory')->insert([
            ['player_id' => $player->id, 'item_id' => 'double_wings', 'quantity' => 1, 'unit_price_paid' => 900, 'created_at' => $now, 'updated_at' => $now],
            ['player_id' => $player->id, 'item_id' => 'turbo_shoes', 'quantity' => 1, 'unit_price_paid' => 800, 'created_at' => $now, 'updated_at' => $now],
            ['player_id' => $player->id, 'item_id' => 'flip_flops', 'quantity' => 1, 'unit_price_paid' => 600, 'created_at' => $now, 'updated_at' => $now],
        ]);
        DB::table('equipment')->insert([
            ['player_id' => $player->id, 'slot' => 'body', 'item_id' => 'double_wings', 'created_at' => $now, 'updated_at' => $now],
            ['player_id' => $player->id, 'slot' => 'shoes', 'item_id' => 'turbo_shoes', 'created_at' => $now, 'updated_at' => $now],
        ]);

        $this->artisan('migrate')->assertSuccessful();

        $this->assertEqualsCanonicalizing(['rocket_tail', 'turbo_shoes', 'bunny_slippers'], DB::table('inventory')->pluck('item_id')->all());
        $this->assertEqualsCanonicalizing(['tail' => 'rocket_tail', 'legs' => 'turbo_shoes'], DB::table('equipment')->pluck('item_id', 'slot')->all());
        $this->assertFalse(Schema::hasColumn('chicken_profiles', 'accessories'));
        $this->assertSame(900, (int) DB::table('inventory')->where('item_id', 'rocket_tail')->value('unit_price_paid'));
    }
}
