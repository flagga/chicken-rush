<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Event, roster, questionnaire, quiz and coin ledger (ARCHITECTURE.md §6). Timestamps UTC, coins integer.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('events', function (Blueprint $t) {
            $t->id();
            $t->string('name');
            // setup | questionnaire | quiz | lobby | racing | finished | published
            $t->string('state')->default('setup');
            $t->string('timezone')->default('Europe/Vienna');
            $t->date('event_date')->nullable();
            $t->timestamp('race_planned_at')->nullable();
            $t->string('config_version');
            $t->timestamp('paused_at')->nullable();
            $t->timestamp('roster_frozen_at')->nullable();
            $t->unsignedInteger('assignment_seed')->nullable();
            $t->timestamps();
        });

        Schema::create('players', function (Blueprint $t) {
            $t->id();
            $t->foreignId('event_id')->constrained()->cascadeOnDelete();
            $t->string('name');
            $t->string('normalized_name');
            $t->timestamp('claimed_at')->nullable();
            $t->timestamp('questionnaire_submitted_at')->nullable();
            // Set when the roster is frozen: only eligible players guess and are guessed.
            $t->boolean('eligible')->default(false);
            $t->timestamp('ready_at')->nullable();
            $t->integer('coins_cached')->default(0);
            $t->timestamps();
            $t->unique(['event_id', 'normalized_name']);
        });

        Schema::create('player_sessions', function (Blueprint $t) {
            $t->id();
            $t->foreignId('player_id')->constrained()->cascadeOnDelete();
            $t->string('token_hash', 64)->unique();
            $t->timestamp('last_seen_at')->nullable();
            $t->timestamp('revoked_at')->nullable();
            $t->timestamps();
        });

        Schema::create('admin_sessions', function (Blueprint $t) {
            $t->id();
            $t->string('token_hash', 64)->unique();
            $t->timestamp('expires_at');
            $t->timestamps();
        });

        Schema::create('questions', function (Blueprint $t) {
            $t->id();
            $t->foreignId('event_id')->constrained()->cascadeOnDelete();
            $t->unsignedTinyInteger('position');
            $t->unsignedTinyInteger('round_index');
            $t->string('prompt', 300);
            $t->timestamps();
            $t->unique(['event_id', 'position']);
        });

        Schema::create('question_options', function (Blueprint $t) {
            $t->id();
            $t->foreignId('question_id')->constrained()->cascadeOnDelete();
            $t->unsignedTinyInteger('position');
            $t->string('label', 120);
            $t->unique(['question_id', 'position']);
        });

        Schema::create('personal_answers', function (Blueprint $t) {
            $t->id();
            $t->foreignId('player_id')->constrained()->cascadeOnDelete();
            $t->foreignId('question_id')->constrained()->cascadeOnDelete();
            $t->foreignId('option_id')->constrained('question_options');
            $t->timestamps();
            $t->unique(['player_id', 'question_id']);
        });

        Schema::create('quiz_rounds', function (Blueprint $t) {
            $t->id();
            $t->foreignId('event_id')->constrained()->cascadeOnDelete();
            $t->unsignedTinyInteger('index');
            $t->timestamp('opens_at')->nullable();
            // null = follow the schedule, 'open' / 'closed' = admin override
            $t->string('override_state')->nullable();
            $t->timestamps();
            $t->unique(['event_id', 'index']);
        });

        Schema::create('quiz_assignments', function (Blueprint $t) {
            $t->id();
            $t->foreignId('question_id')->constrained()->cascadeOnDelete();
            $t->foreignId('guesser_id')->constrained('players')->cascadeOnDelete();
            $t->foreignId('target_id')->constrained('players')->cascadeOnDelete();
            $t->unsignedTinyInteger('display_order');
            $t->unique(['question_id', 'guesser_id', 'target_id']);
        });

        Schema::create('quiz_submissions', function (Blueprint $t) {
            $t->id();
            $t->foreignId('guesser_id')->constrained('players')->cascadeOnDelete();
            $t->foreignId('question_id')->constrained()->cascadeOnDelete();
            $t->unsignedTinyInteger('correct_count');
            $t->timestamp('submitted_at');
            $t->unique(['guesser_id', 'question_id']);
        });

        Schema::create('quiz_guesses', function (Blueprint $t) {
            $t->id();
            $t->foreignId('submission_id')->constrained('quiz_submissions')->cascadeOnDelete();
            $t->foreignId('assignment_id')->unique()->constrained('quiz_assignments')->cascadeOnDelete();
            $t->foreignId('option_id')->constrained('question_options');
            $t->boolean('correct');
        });

        Schema::create('coin_ledger', function (Blueprint $t) {
            $t->id();
            $t->foreignId('player_id')->constrained()->cascadeOnDelete();
            $t->integer('delta');
            $t->string('reason', 40);
            $t->string('reference', 80)->nullable();
            // Every booking has a natural key, so a retried or parallel request can never pay twice.
            $t->string('idempotency_key', 120)->unique();
            $t->timestamp('created_at');
        });

        Schema::create('audit_log', function (Blueprint $t) {
            $t->id();
            $t->string('actor', 40);
            $t->string('action', 60);
            $t->string('entity', 60)->nullable();
            $t->json('metadata')->nullable();
            $t->timestamp('created_at');
        });
    }

    public function down(): void
    {
        foreach (['audit_log', 'coin_ledger', 'quiz_guesses', 'quiz_submissions', 'quiz_assignments', 'quiz_rounds', 'personal_answers', 'question_options', 'questions', 'admin_sessions', 'player_sessions', 'players', 'events'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
