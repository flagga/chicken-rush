<?php

namespace App\Services;

use App\Models\CoinLedgerEntry;
use App\Models\Player;

/** The ledger is the source of truth; `players.coins_cached` is updated in the same transaction. */
final class CoinLedger
{
    /** Books once per idempotency key; returns false if that booking already exists. Call inside a transaction. */
    public function book(Player $player, int $delta, string $reason, string $reference, string $key): bool
    {
        $inserted = CoinLedgerEntry::query()->insertOrIgnore([
            'player_id' => $player->id,
            'delta' => $delta,
            'reason' => $reason,
            'reference' => $reference,
            'idempotency_key' => $key,
            'created_at' => now(),
        ]);
        if ($inserted === 0) {
            return false;
        }
        $player->coins_cached = (int) CoinLedgerEntry::query()->where('player_id', $player->id)->sum('delta');
        $player->save();

        return true;
    }
}
