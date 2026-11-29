<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QuizAssignment extends Model
{
    public $timestamps = false;

    protected $guarded = [];

    public function target(): BelongsTo
    {
        return $this->belongsTo(Player::class, 'target_id');
    }
}
