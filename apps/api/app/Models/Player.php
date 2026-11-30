<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Player extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'claimed_at' => 'datetime',
            'questionnaire_submitted_at' => 'datetime',
            'ready_at' => 'datetime',
            'eligible' => 'boolean',
            'seen' => 'array',
        ];
    }

    public static function normalize(string $name): string
    {
        return mb_strtolower(preg_replace('/\s+/u', ' ', trim($name)));
    }

    public function event(): BelongsTo
    {
        return $this->belongsTo(Event::class);
    }

    public function sessions(): HasMany
    {
        return $this->hasMany(PlayerSession::class);
    }

    public function answers(): HasMany
    {
        return $this->hasMany(PersonalAnswer::class);
    }
}
