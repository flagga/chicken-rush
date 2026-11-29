<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CoinLedgerEntry extends Model
{
    public const UPDATED_AT = null;

    protected $table = 'coin_ledger';

    protected $guarded = [];
}
