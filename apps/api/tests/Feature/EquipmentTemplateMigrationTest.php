<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class EquipmentTemplateMigrationTest extends GameTestCase
{
    public function test_existing_purchases_move_to_the_renamed_items_and_slots(): void
    {
        [$player] = $this->playersWithQuestionnaires(1);
        // Back to the state before the item migrations (000004 templates, 000005 tail feathers, 000006 shoes).
        $this->artisan('migrate:rollback', ['--step' => 3])->assertSuccessful();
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
