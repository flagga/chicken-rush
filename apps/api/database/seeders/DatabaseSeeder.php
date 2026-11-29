<?php

namespace Database\Seeders;

use App\Services\EventSetup;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        app(EventSetup::class)->ensureEvent();
    }
}
