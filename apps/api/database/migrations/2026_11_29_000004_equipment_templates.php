<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Equipment as one visual template per slot (decision 2026-11-29): slots head/back/legs/glasses, six items renamed
 * (same effect and price), free cosmetic accessories removed. Existing purchases keep their value.
 */
return new class extends Migration
{
    private const ITEMS = [
        'headphones' => 'sport_helmet',
        'sports_jersey' => 'hydration_pack',
        'aero_wings' => 'glider_pack',
        'double_wings' => 'rocket_pack',
        'sweatband' => 'sport_glasses',
        'lucky_feather' => 'lucky_glasses',
    ];

    private const SLOTS = ['body' => 'back', 'shoes' => 'legs', 'accessory' => 'glasses'];

    public function up(): void
    {
        $this->rename(self::ITEMS, self::SLOTS);
        Schema::table('chicken_profiles', fn ($t) => $t->dropColumn('accessories'));
    }

    public function down(): void
    {
        Schema::table('chicken_profiles', fn ($t) => $t->json('accessories')->default('[]'));
        $this->rename(array_flip(self::ITEMS), array_flip(self::SLOTS));
    }

    /** @param  array<string, string>  $items  @param  array<string, string>  $slots */
    private function rename(array $items, array $slots): void
    {
        foreach ($items as $from => $to) {
            DB::table('inventory')->where('item_id', $from)->update(['item_id' => $to]);
            DB::table('equipment')->where('item_id', $from)->update(['item_id' => $to]);
        }
        foreach ($slots as $from => $to) {
            DB::table('equipment')->where('slot', $from)->update(['slot' => $to]);
        }
    }
};
