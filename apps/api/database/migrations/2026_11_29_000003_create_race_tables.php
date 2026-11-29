<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Races with their frozen participant snapshot and the authoritative results from the game server. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('races', function (Blueprint $t) {
            $t->id();
            $t->foreignId('event_id')->constrained()->cascadeOnDelete();
            // pending | running | finished | aborted | failed
            $t->string('status')->default('pending');
            $t->string('level_id', 64);
            $t->string('config_version');
            $t->string('config_hash', 64);
            $t->foreignId('restart_of')->nullable()->constrained('races')->nullOnDelete();
            $t->string('abort_reason', 300)->nullable();
            $t->timestamp('started_at')->nullable();
            $t->timestamp('ended_at')->nullable();
            $t->timestamps();
        });

        Schema::create('race_entries', function (Blueprint $t) {
            $t->id();
            $t->foreignId('race_id')->constrained()->cascadeOnDelete();
            $t->foreignId('player_id')->constrained()->cascadeOnDelete();
            $t->json('snapshot');
            $t->unique(['race_id', 'player_id']);
        });

        Schema::create('race_results', function (Blueprint $t) {
            $t->id();
            $t->foreignId('race_id')->constrained()->cascadeOnDelete();
            $t->foreignId('player_id')->constrained()->cascadeOnDelete();
            $t->string('status', 20);
            $t->unsignedInteger('finish_ms')->nullable();
            $t->unsignedSmallInteger('rank');
            $t->unsignedTinyInteger('checkpoint');
            $t->unsignedInteger('progress');
            $t->unsignedSmallInteger('deaths');
            $t->unsignedSmallInteger('hits_dealt');
            $t->unsignedSmallInteger('hits_taken');
            $t->unique(['race_id', 'player_id']);
        });
    }

    public function down(): void
    {
        foreach (['race_results', 'race_entries', 'races'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
