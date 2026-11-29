<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Shop, training and appearance (ARCHITECTURE.md §6). Item ids refer to the versioned game config. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('inventory', function (Blueprint $t) {
            $t->id();
            $t->foreignId('player_id')->constrained()->cascadeOnDelete();
            $t->string('item_id', 40);
            $t->unsignedInteger('quantity');
            // Refunds pay back exactly what was paid.
            $t->unsignedInteger('unit_price_paid');
            $t->timestamps();
            $t->unique(['player_id', 'item_id']);
        });

        Schema::create('equipment', function (Blueprint $t) {
            $t->id();
            $t->foreignId('player_id')->constrained()->cascadeOnDelete();
            $t->string('slot', 20);
            $t->string('item_id', 40);
            $t->timestamps();
            $t->unique(['player_id', 'slot']);
        });

        Schema::create('attribute_levels', function (Blueprint $t) {
            $t->id();
            $t->foreignId('player_id')->constrained()->cascadeOnDelete();
            $t->string('attribute', 20);
            $t->unsignedTinyInteger('level')->default(0);
            // Price paid per level, so refunding the last level returns exactly that amount.
            $t->json('paid_prices');
            $t->timestamps();
            $t->unique(['player_id', 'attribute']);
        });

        Schema::create('chicken_profiles', function (Blueprint $t) {
            $t->foreignId('player_id')->primary()->constrained()->cascadeOnDelete();
            $t->string('chicken_name', 40);
            $t->string('color', 20);
            $t->string('hair', 20);
            $t->json('accessories');
            $t->timestamps();
        });
    }

    public function down(): void
    {
        foreach (['chicken_profiles', 'attribute_levels', 'equipment', 'inventory'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
