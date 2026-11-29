<?php

namespace Tests\Unit;

use App\Services\AssignmentGenerator;
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class AssignmentGeneratorTest extends TestCase
{
    public static function rosterSizes(): array
    {
        return array_map(fn ($n) => [$n], [4, 5, 6, 7, 10, 11, 16, 24, 25, 26, 31]);
    }

    #[DataProvider('rosterSizes')]
    public function test_three_distinct_targets_and_exactly_three_incoming_per_question(int $n): void
    {
        $ids = range(101, 100 + $n);
        $plan = (new AssignmentGenerator)->generate($ids, 10, 3, 1234);
        $pairs = [];
        foreach ($plan as $perQuestion) {
            $incoming = array_fill_keys($ids, 0);
            $this->assertCount($n, $perQuestion);
            foreach ($perQuestion as $guesser => $targets) {
                $this->assertCount(3, array_unique($targets));
                $this->assertNotContains($guesser, $targets);
                foreach ($targets as $t) {
                    $incoming[$t]++;
                    $pairs["{$guesser}-{$t}"] = ($pairs["{$guesser}-{$t}"] ?? 0) + 1;
                }
            }
            $this->assertSame([3], array_values(array_unique($incoming)));
        }
        // Over 30 tips per guesser every colleague is guessed as evenly as possible.
        $perGuesser = [];
        foreach ($pairs as $key => $count) {
            $perGuesser[explode('-', $key)[0]][] = $count;
        }
        foreach ($perGuesser as $counts) {
            if ($n - 1 <= 30) {
                $this->assertCount($n - 1, $counts, 'everyone else is guessed at least once');
            }
            $this->assertLessThanOrEqual(1, max($counts) - min($counts));
        }
    }

    public function test_is_deterministic_for_a_seed(): void
    {
        $g = new AssignmentGenerator;
        $this->assertSame($g->generate(range(1, 12), 10, 3, 42), $g->generate(range(1, 12), 10, 3, 42));
        $this->assertNotSame($g->generate(range(1, 12), 10, 3, 42), $g->generate(range(1, 12), 10, 3, 43));
    }

    public function test_needs_at_least_four_players(): void
    {
        $this->expectException(InvalidArgumentException::class);
        (new AssignmentGenerator)->generate([1, 2, 3], 10, 3, 1);
    }
}
