<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

/**
 * How chickens look to the others: name of the chicken, feather colour and hairstyle. Never equipment, coins or
 * answers — those stay private until the race (GAME_DESIGN §1).
 */
class ChickenLooks
{
    public function __construct(private readonly GameConfig $config) {}

    /**
     * @param  array<int, string>  $names  player id => player name (fallback chicken name)
     * @return array<int, array{chickenName: string, color: string, hair: string}>
     */
    public function of(array $names): array
    {
        $profiles = DB::table('chicken_profiles')->whereIn('player_id', array_keys($names))->get()->keyBy('player_id');
        $defaults = $this->config->data['cosmetics'];
        $looks = [];
        foreach ($names as $id => $name) {
            $p = $profiles[$id] ?? null;
            $looks[$id] = [
                'chickenName' => $p->chicken_name ?? $name,
                'color' => $p->color ?? $defaults['colors'][0]['id'],
                'hair' => $p->hair ?? $defaults['hairstyles'][0]['id'],
            ];
        }

        return $looks;
    }
}
