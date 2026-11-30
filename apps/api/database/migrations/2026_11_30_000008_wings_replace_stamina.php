<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * The sprint key and stamina are gone (2026-11-30); wing power (Flügelstärke) takes stamina's place. Trained levels
 * and what was paid for them carry over 1:1.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('attribute_levels')->where('attribute', 'stamina')->update(['attribute' => 'wings']);
    }

    public function down(): void
    {
        DB::table('attribute_levels')->where('attribute', 'wings')->update(['attribute' => 'stamina']);
    }
};
