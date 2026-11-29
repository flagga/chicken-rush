<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AuditLog extends Model
{
    public const UPDATED_AT = null;

    protected $table = 'audit_log';

    protected $guarded = [];

    protected function casts(): array
    {
        return ['metadata' => 'array'];
    }

    public static function record(string $actor, string $action, ?string $entity = null, array $metadata = []): void
    {
        static::create(['actor' => $actor, 'action' => $action, 'entity' => $entity, 'metadata' => $metadata ?: null]);
    }
}
