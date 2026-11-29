<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Event extends Model
{
    public const SETUP = 'setup';

    public const QUESTIONNAIRE = 'questionnaire';

    public const QUIZ = 'quiz';

    public const LOBBY = 'lobby';

    public const RACING = 'racing';

    public const FINISHED = 'finished';

    public const PUBLISHED = 'published';

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'event_date' => 'date',
            'race_planned_at' => 'datetime',
            'paused_at' => 'datetime',
            'roster_frozen_at' => 'datetime',
        ];
    }

    public function players(): HasMany
    {
        return $this->hasMany(Player::class);
    }

    public function questions(): HasMany
    {
        return $this->hasMany(Question::class)->orderBy('position');
    }

    public function rounds(): HasMany
    {
        return $this->hasMany(QuizRound::class)->orderBy('index');
    }

    public function isPaused(): bool
    {
        return $this->paused_at !== null;
    }

    /** Quiz answers can be submitted (catch-up included) from the quiz phase until the race starts. */
    public function quizPhaseActive(): bool
    {
        return in_array($this->state, [self::QUIZ, self::LOBBY], true);
    }
}
