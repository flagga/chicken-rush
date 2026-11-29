<?php

namespace App\Models;

use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Model;

class QuizRound extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return ['opens_at' => 'datetime'];
    }

    /** Evaluated against server time on every request, so no cron is needed for releases. */
    public function isOpen(CarbonInterface $now): bool
    {
        if ($this->override_state === 'open') {
            return true;
        }
        if ($this->override_state === 'closed') {
            return false;
        }

        return $this->opens_at !== null && $now->greaterThanOrEqualTo($this->opens_at);
    }
}
