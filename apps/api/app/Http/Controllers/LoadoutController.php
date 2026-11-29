<?php

namespace App\Http\Controllers;

use App\Services\ShopService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class LoadoutController
{
    public function __construct(private readonly ShopService $shop) {}

    public function show(Request $request): JsonResponse
    {
        return response()->json($this->shop->loadout($request->attributes->get('player')));
    }

    public function buy(Request $request): JsonResponse
    {
        $d = $request->validate(['itemId' => ['required', 'string', 'max:40'], 'quantity' => ['required', 'integer', 'min:1', 'max:99'], 'key' => ['required', 'uuid']]);

        return $this->after($request, fn ($p) => $this->shop->buy($p, $d['itemId'], $d['quantity'], $d['key']));
    }

    public function sell(Request $request): JsonResponse
    {
        $d = $request->validate(['itemId' => ['required', 'string', 'max:40'], 'quantity' => ['required', 'integer', 'min:1', 'max:99'], 'unequip' => ['boolean'], 'key' => ['required', 'uuid']]);

        return $this->after($request, fn ($p) => $this->shop->sell($p, $d['itemId'], $d['quantity'], (bool) ($d['unequip'] ?? false), $d['key']));
    }

    public function equip(Request $request, string $slot): JsonResponse
    {
        $d = $request->validate(['itemId' => ['present', 'nullable', 'string', 'max:40']]);

        return $this->after($request, fn ($p) => $this->shop->equip($p, $slot, $d['itemId']));
    }

    public function upgrade(Request $request, string $attribute): JsonResponse
    {
        $d = $request->validate(['key' => ['required', 'uuid']]);

        return $this->after($request, fn ($p) => $this->shop->upgrade($p, $attribute, $d['key']));
    }

    public function refund(Request $request, string $attribute): JsonResponse
    {
        $d = $request->validate(['key' => ['required', 'uuid']]);

        return $this->after($request, fn ($p) => $this->shop->refundLevel($p, $attribute, $d['key']));
    }

    public function profile(Request $request): JsonResponse
    {
        $d = $request->validate([
            'chickenName' => ['required', 'string', 'max:60'],
            'color' => ['required', 'string', 'max:20'],
            'hair' => ['required', 'string', 'max:20'],
            'accessories' => ['present', 'array', 'max:10'],
            'accessories.*' => ['string', 'max:20'],
        ]);

        return $this->after($request, fn ($p) => $this->shop->updateProfile($p, $d['chickenName'], $d['color'], $d['hair'], $d['accessories']));
    }

    /** Every mutation answers with the fresh loadout so the UI never computes balances itself. */
    private function after(Request $request, callable $action): JsonResponse
    {
        $player = $request->attributes->get('player');
        $action($player);

        return response()->json($this->shop->loadout($player));
    }
}
