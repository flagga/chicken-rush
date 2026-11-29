<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Race extends Model
{
    public const PENDING = 'pending';

    public const RUNNING = 'running';

    public const FINISHED = 'finished';

    public const ABORTED = 'aborted';

    public const FAILED = 'failed';

    protected $guarded = [];

    protected function casts(): array
    {
        return ['started_at' => 'datetime', 'ended_at' => 'datetime'];
    }

    public function entries(): HasMany
    {
        return $this->hasMany(RaceEntry::class);
    }

    public function results(): HasMany
    {
        return $this->hasMany(RaceResult::class)->orderBy('rank');
    }

    /** Id used by the game server and in tickets. */
    public function gameId(): string
    {
        return "race-{$this->id}";
    }
}
