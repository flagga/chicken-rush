<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Spontaneous fun races next to the event race: the admin opens a sign-up any time, whoever wants joins, results do
 * not count for the event. Status "signup" is only used by fun races.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('races', function (Blueprint $t) {
            $t->string('kind', 16)->default('event')->after('event_id');
        });
    }

    public function down(): void
    {
        Schema::table('races', function (Blueprint $t) {
            $t->dropColumn('kind');
        });
    }
};
