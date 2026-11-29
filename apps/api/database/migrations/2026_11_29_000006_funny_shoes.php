<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Open shoes did not fit the thin chicken toes (decision 2026-11-29): same effects and prices, closed funny shoes. */
return new class extends Migration
{
    private const ITEMS = [
        'flip_flops' => 'bunny_slippers',
        'ice_claws' => 'suction_shoes',
    ];

    public function up(): void
    {
        $this->rename(self::ITEMS);
    }

    public function down(): void
    {
        $this->rename(array_flip(self::ITEMS));
    }

    /** @param  array<string, string>  $items */
    private function rename(array $items): void
    {
        foreach ($items as $from => $to) {
            DB::table('inventory')->where('item_id', $from)->update(['item_id' => $to]);
            DB::table('equipment')->where('item_id', $from)->update(['item_id' => $to]);
        }
    }
};
