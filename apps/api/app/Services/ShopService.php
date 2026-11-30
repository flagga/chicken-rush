<?php

namespace App\Services;

use App\Models\Event;
use App\Models\Player;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Purchases, refunds, equipment, training and appearance. Prices come only from the server-side config;
 * every money-moving call carries a client idempotency key, so a double click or retry is applied once.
 */
final class ShopService
{
    public function __construct(
        private readonly GameConfig $config,
        private readonly CoinLedger $ledger,
        private readonly EventSetup $events,
    ) {}

    /** @return array<string, mixed> */
    public function loadout(Player $player): array
    {
        $player->refresh();
        $training = DB::table('attribute_levels')->where('player_id', $player->id)->pluck('level', 'attribute')->map(fn ($l) => (int) $l);
        $profile = DB::table('chicken_profiles')->where('player_id', $player->id)->first();
        $defaults = $this->config->data['cosmetics'];

        return [
            'coins' => $player->coins_cached,
            'locked' => $this->lockReason($player),
            'inventory' => DB::table('inventory')->where('player_id', $player->id)->orderBy('item_id')->get(['item_id', 'quantity', 'unit_price_paid'])
                ->map(fn ($r) => ['itemId' => $r->item_id, 'quantity' => (int) $r->quantity, 'unitPricePaid' => (int) $r->unit_price_paid])->values(),
            'equipment' => (object) DB::table('equipment')->where('player_id', $player->id)->pluck('item_id', 'slot')->all(),
            'training' => (object) collect($this->config->data['attributes']['list'])->mapWithKeys(fn ($a) => [$a['id'] => $training[$a['id']] ?? 0])->all(),
            'profile' => [
                'chickenName' => $profile->chicken_name ?? $player->name,
                'color' => $profile->color ?? $defaults['colors'][0]['id'],
                'hair' => $profile->hair ?? $defaults['hairstyles'][0]['id'],
            ],
        ];
    }

    public function buy(Player $player, string $itemId, int $quantity, string $key): void
    {
        $this->mutate($player, function (Player $player) use ($itemId, $quantity, $key) {
            [$item, $isEquipment] = $this->item($itemId);
            $row = DB::table('inventory')->where('player_id', $player->id)->where('item_id', $itemId)->first();
            $owned = (int) ($row->quantity ?? 0);
            $max = $isEquipment ? 1 : ($item['maxQuantity'] ?? $this->config->data['maxSpecialItemQuantity']);
            if ($quantity < 1 || $owned + $quantity > $max) {
                throw new GameConflict($isEquipment ? 'Dieses Teil besitzt du schon.' : "Höchstens {$max} Stück pro Item.");
            }
            if ($row && (int) $row->unit_price_paid !== $item['price']) {
                throw new GameConflict('Der Preis hat sich geändert. Bitte zuerst zurückgeben.');
            }
            $total = $item['price'] * $quantity;
            $this->charge($player, $total, 'shop_buy', "item:{$itemId}x{$quantity}", $key);
            DB::table('inventory')->upsert(
                [['player_id' => $player->id, 'item_id' => $itemId, 'quantity' => $owned + $quantity, 'unit_price_paid' => $item['price'], 'created_at' => now(), 'updated_at' => now()]],
                ['player_id', 'item_id'],
                ['quantity', 'unit_price_paid', 'updated_at'],
            );
        });
    }

    public function sell(Player $player, string $itemId, int $quantity, bool $unequip, string $key): void
    {
        $this->mutate($player, function (Player $player) use ($itemId, $quantity, $unequip, $key) {
            $this->item($itemId);
            $row = DB::table('inventory')->where('player_id', $player->id)->where('item_id', $itemId)->first();
            if (! $row || $quantity < 1 || $quantity > (int) $row->quantity) {
                throw new GameConflict('So viele besitzt du nicht.');
            }
            $equipped = DB::table('equipment')->where('player_id', $player->id)->where('item_id', $itemId);
            if ($equipped->exists()) {
                if (! $unequip) {
                    throw new GameConflict('Das Teil ist angelegt. Erst ablegen oder beim Verkauf ablegen lassen.');
                }
                $equipped->delete();
            }
            if (! $this->ledger->book($player, (int) $row->unit_price_paid * $quantity, 'shop_sell', "item:{$itemId}x{$quantity}", "shop:{$player->id}:{$key}")) {
                throw new AlreadyApplied;
            }
            $left = (int) $row->quantity - $quantity;
            $q = DB::table('inventory')->where('id', $row->id);
            $left === 0 ? $q->delete() : $q->update(['quantity' => $left, 'updated_at' => now()]);
        });
    }

    public function equip(Player $player, string $slot, ?string $itemId): void
    {
        $this->mutate($player, function (Player $player) use ($slot, $itemId) {
            if (! in_array($slot, array_column($this->config->data['equipment'], 'slot'), true)) {
                throw new GameValidation('Unbekannter Slot.');
            }
            if ($itemId === null) {
                DB::table('equipment')->where('player_id', $player->id)->where('slot', $slot)->delete();

                return;
            }
            [$item, $isEquipment] = $this->item($itemId);
            if (! $isEquipment || $item['slot'] !== $slot) {
                throw new GameValidation('Dieses Teil passt nicht in diesen Slot.');
            }
            if (! DB::table('inventory')->where('player_id', $player->id)->where('item_id', $itemId)->exists()) {
                throw new GameConflict('Dieses Teil besitzt du nicht.');
            }
            DB::table('equipment')->upsert([['player_id' => $player->id, 'slot' => $slot, 'item_id' => $itemId, 'created_at' => now(), 'updated_at' => now()]], ['player_id', 'slot'], ['item_id', 'updated_at']);
        });
    }

    public function upgrade(Player $player, string $attribute, string $key): void
    {
        $this->mutate($player, function (Player $player) use ($attribute, $key) {
            $row = $this->attributeRow($player, $attribute);
            $level = (int) $row->level;
            if ($level >= count($this->config->data['training']['levelPrices'])) {
                throw new GameConflict('Höchste Stufe erreicht.');
            }
            $price = $this->trainingPrice($attribute, $level + 1);
            $this->charge($player, $price, 'training_buy', "{$attribute}:".($level + 1), $key);
            $paid = json_decode($row->paid_prices, true);
            $paid[] = $price;
            DB::table('attribute_levels')->where('id', $row->id)->update(['level' => $level + 1, 'paid_prices' => json_encode($paid), 'updated_at' => now()]);
        });
    }

    /** Price of training level `$level` (1-based): base price × the attribute's factor, rounded to 10 (protocol `trainingPrice`). */
    public function trainingPrice(string $attribute, int $level): int
    {
        $attr = collect($this->config->data['attributes']['list'])->firstWhere('id', $attribute);
        $factor = $attr['trainingPriceFactor'] ?? 1;

        return (int) (round($this->config->data['training']['levelPrices'][$level - 1] * $factor / 10) * 10);
    }

    /** Only the last bought level can be returned, for exactly what was paid for it. */
    public function refundLevel(Player $player, string $attribute, string $key): void
    {
        $this->mutate($player, function (Player $player) use ($attribute, $key) {
            $row = $this->attributeRow($player, $attribute);
            $paid = json_decode($row->paid_prices, true);
            if ((int) $row->level === 0 || $paid === []) {
                throw new GameConflict('Keine Stufe zum Zurückgeben.');
            }
            $price = array_pop($paid);
            if (! $this->ledger->book($player, $price, 'training_refund', "{$attribute}:{$row->level}", "shop:{$player->id}:{$key}")) {
                throw new AlreadyApplied;
            }
            DB::table('attribute_levels')->where('id', $row->id)->update(['level' => (int) $row->level - 1, 'paid_prices' => json_encode($paid), 'updated_at' => now()]);
        });
    }

    /**
     * Admin: give everything back at the price paid (items, training), unequip all. Works regardless of locks except
     * during the event race.
     */
    public function resetBuild(Player $player): int
    {
        return DB::transaction(function () use ($player) {
            if ($this->events->current()->state === Event::RACING) {
                throw new GameConflict('Während des Rennens kann die Ausrüstung nicht geändert werden.');
            }
            $refund = (int) DB::table('inventory')->where('player_id', $player->id)->get()->sum(fn ($r) => (int) $r->unit_price_paid * (int) $r->quantity);
            foreach (DB::table('attribute_levels')->where('player_id', $player->id)->get() as $row) {
                $refund += array_sum(json_decode($row->paid_prices, true) ?: []);
            }
            DB::table('equipment')->where('player_id', $player->id)->delete();
            DB::table('inventory')->where('player_id', $player->id)->delete();
            DB::table('attribute_levels')->where('player_id', $player->id)->update(['level' => 0, 'paid_prices' => '[]', 'updated_at' => now()]);
            if ($refund > 0) {
                $this->ledger->book($player, $refund, 'admin_reset', 'build', 'admin:'.$player->id.':reset:'.Str::uuid());
            }

            return $refund;
        });
    }

    /** Admin: set the balance to exactly `$coins` (booked as a correction, so the ledger stays complete). */
    public function setCoins(Player $player, int $coins): void
    {
        DB::transaction(function () use ($player, $coins) {
            $player->refresh();
            $delta = $coins - $player->coins_cached;
            if ($delta !== 0) {
                $this->ledger->book($player, $delta, 'admin_adjust', "set:{$coins}", 'admin:'.$player->id.':coins:'.Str::uuid());
            }
        });
    }

    public function updateProfile(Player $player, string $name, string $color, string $hair): void
    {
        $c = $this->config->data['cosmetics'];
        $name = trim(preg_replace('/\s+/u', ' ', $name));
        if ($name === '' || mb_strlen($name) > $c['maxChickenNameLength']) {
            throw new GameValidation("Der Hühnername braucht 1 bis {$c['maxChickenNameLength']} Zeichen.");
        }
        $ids = fn (string $key) => array_column($c[$key], 'id');
        if (! in_array($color, $ids('colors'), true) || ! in_array($hair, $ids('hairstyles'), true)) {
            throw new GameValidation('Ungültige Auswahl.');
        }
        $this->mutate($player, function (Player $player) use ($name, $color, $hair) {
            DB::table('chicken_profiles')->upsert(
                [['player_id' => $player->id, 'chicken_name' => $name, 'color' => $color, 'hair' => $hair, 'created_at' => now(), 'updated_at' => now()]],
                ['player_id'],
                ['chicken_name', 'color', 'hair', 'updated_at'],
            );
        });
    }

    /** Why changes are not possible right now, or null. Ready and the race start freeze the build. */
    public function lockReason(Player $player): ?string
    {
        $event = $this->events->current();
        if (! in_array($event->state, [Event::QUESTIONNAIRE, Event::QUIZ, Event::LOBBY], true)) {
            return $event->state === Event::SETUP ? 'Das Event ist noch nicht geöffnet.' : 'Das Rennen hat begonnen – Ausrüstung ist eingefroren.';
        }
        if ($event->isPaused()) {
            return 'Das Spiel ist pausiert.';
        }
        if ($player->ready_at !== null) {
            return 'Du bist bereit für das Rennen. Hebe „Bereit“ auf, um etwas zu ändern.';
        }

        return null;
    }

    private function mutate(Player $player, callable $change): void
    {
        try {
            DB::transaction(function () use ($player, $change) {
                $player->refresh();
                if ($reason = $this->lockReason($player)) {
                    throw new GameConflict($reason);
                }
                $change($player);
            });
        } catch (AlreadyApplied) {
            // Same idempotency key as an earlier, successful request: nothing to do.
        }
    }

    private function charge(Player $player, int $amount, string $reason, string $reference, string $key): void
    {
        if ($player->coins_cached < $amount) {
            throw new GameConflict('Nicht genug Coins.');
        }
        if (! $this->ledger->book($player, -$amount, $reason, $reference, "shop:{$player->id}:{$key}")) {
            throw new AlreadyApplied;
        }
    }

    /** @return array{0: array<string, mixed>, 1: bool} catalog entry and whether it is equipment */
    private function item(string $itemId): array
    {
        foreach ($this->config->data['equipment'] as $item) {
            if ($item['id'] === $itemId) {
                return [$item, true];
            }
        }
        foreach ($this->config->data['specialItems'] as $item) {
            if ($item['id'] === $itemId) {
                return [$item, false];
            }
        }
        throw new GameValidation('Unbekanntes Item.');
    }

    private function attributeRow(Player $player, string $attribute): object
    {
        if (! in_array($attribute, array_column($this->config->data['attributes']['list'], 'id'), true)) {
            throw new GameValidation('Unbekanntes Attribut.');
        }
        DB::table('attribute_levels')->insertOrIgnore(['player_id' => $player->id, 'attribute' => $attribute, 'level' => 0, 'paid_prices' => '[]', 'created_at' => now(), 'updated_at' => now()]);

        return DB::table('attribute_levels')->where('player_id', $player->id)->where('attribute', $attribute)->first();
    }
}
