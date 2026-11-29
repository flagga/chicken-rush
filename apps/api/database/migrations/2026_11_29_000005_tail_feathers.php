<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * The backpack slot becomes tail feathers (decision 2026-11-29): same effects and prices, new names and slot.
 */
return new class extends Migration
{
    private const ITEMS = [
        'hydration_pack' => 'sport_tail',
        'glider_pack' => 'fan_tail',
        'rocket_pack' => 'rocket_tail',
    ];

    public function up(): void
    {
        $this->rename(self::ITEMS, 'back', 'tail');
    }

    public function down(): void
    {
        $this->rename(array_flip(self::ITEMS), 'tail', 'back');
    }

    /** @param  array<string, string>  $items */
    private function rename(array $items, string $fromSlot, string $toSlot): void
    {
        foreach ($items as $from => $to) {
            DB::table('inventory')->where('item_id', $from)->update(['item_id' => $to]);
            DB::table('equipment')->where('item_id', $from)->update(['item_id' => $to]);
        }
        DB::table('equipment')->where('slot', $fromSlot)->update(['slot' => $toSlot]);
    }
};
