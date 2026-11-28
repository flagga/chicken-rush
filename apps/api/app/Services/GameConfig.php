<?php

namespace App\Services;

use Opis\JsonSchema\Errors\ErrorFormatter;
use Opis\JsonSchema\Validator;
use RuntimeException;

/**
 * Versioned game configuration shared with the TypeScript game core.
 * Validated against the JSON Schema generated from packages/protocol (cross-field rules are checked in TS CI).
 */
final class GameConfig
{
    /** @param array<string, mixed> $data */
    private function __construct(
        public readonly array $data,
        public readonly string $hash,
    ) {}

    public static function load(string $path, string $schemaPath): self
    {
        $raw = @file_get_contents($path);
        if ($raw === false) {
            throw new RuntimeException("Game config not readable: {$path}");
        }
        $schema = @file_get_contents($schemaPath);
        if ($schema === false) {
            throw new RuntimeException("Game config schema not readable: {$schemaPath}");
        }

        $result = (new Validator)->validate(json_decode($raw), $schema);
        if (! $result->isValid()) {
            $errors = (new ErrorFormatter)->format($result->error());
            throw new RuntimeException('Invalid game config: '.json_encode($errors, JSON_UNESCAPED_UNICODE));
        }

        // Same hash as the game server (sha256 over raw bytes) so both can prove they run one config.
        return new self(json_decode($raw, true, flags: JSON_THROW_ON_ERROR), hash('sha256', $raw));
    }

    public function version(): string
    {
        return $this->data['version'];
    }
}
