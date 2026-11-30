<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Special items reduced to three kinds (decision 2026-11-30): eggs to throw, a shield, nitro and the jump feather.
 * Whatever a player bought of the retired items is refunded at the price paid (booked in the coin ledger).
 */
return new class extends Migration
{
    private const RETIRED = ['corn', 'bubble', 'parachute', 'banana', 'cluck_bomb', 'feather_storm', 'power_flap', 'rubber_rope'];

    public function up(): void
    {
        $rows = DB::table('inventory')->whereIn('item_id', self::RETIRED)->get();
        foreach ($rows as $row) {
            DB::table('coin_ledger')->insertOrIgnore([
                'player_id' => $row->player_id,
                'delta' => (int) $row->unit_price_paid * (int) $row->quantity,
                'reason' => 'item_retired',
                'reference' => "item:{$row->item_id}x{$row->quantity}",
                'idempotency_key' => "retire:{$row->player_id}:{$row->item_id}",
                'created_at' => now(),
            ]);
        }
        foreach ($rows->pluck('player_id')->unique() as $playerId) {
            DB::table('players')->where('id', $playerId)->update(['coins_cached' => (int) DB::table('coin_ledger')->where('player_id', $playerId)->sum('delta')]);
        }
        DB::table('inventory')->whereIn('item_id', self::RETIRED)->delete();
    }

    public function down(): void
    {
        // Refunds stay booked; the retired items do not come back.
    }
};
