<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The story (docs/STORY.md): which of Oma Gertrude's lines and story moments (legend, hatching) a player has already
 * seen, so they do not repeat on another device.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('players', function (Blueprint $t) {
            $t->json('seen')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('players', function (Blueprint $t) {
            $t->dropColumn('seen');
        });
    }
};
