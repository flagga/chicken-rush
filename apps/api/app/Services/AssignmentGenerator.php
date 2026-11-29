<?php

namespace App\Services;

use InvalidArgumentException;
use Random\Engine\Mt19937;
use Random\Randomizer;

/**
 * Fair quiz assignments (ARCHITECTURE.md §7): the roster is shuffled once with a stored seed; for each question every
 * player gets the players at k distinct non-zero cyclic offsets. That guarantees k distinct targets, never oneself,
 * and exactly k incoming guesses per player and question. Offsets advance through 1..n-1 from question to question,
 * so over all questions every pair repeats as evenly as possible (25 players, 30 tips: each colleague once or twice).
 */
final class AssignmentGenerator
{
    /**
     * @param  list<int>  $playerIds
     * @return array<int, array<int, list<int>>> question index (0-based) => guesser id => target ids in display order
     */
    public function generate(array $playerIds, int $questionCount, int $targetsPerQuestion, int $seed): array
    {
        $n = count($playerIds);
        if ($n < $targetsPerQuestion + 1) {
            throw new InvalidArgumentException('need at least '.($targetsPerQuestion + 1)." eligible players, got {$n}");
        }
        $random = new Randomizer(new Mt19937($seed));
        $order = $random->shuffleArray(array_values($playerIds));
        $offsetCount = $n - 1;
        $result = [];
        $cursor = 0;
        for ($q = 0; $q < $questionCount; $q++) {
            $offsets = [];
            for ($k = 0; $k < $targetsPerQuestion; $k++) {
                $offsets[] = ($cursor++ % $offsetCount) + 1;
            }
            foreach ($order as $i => $guesser) {
                $targets = array_map(fn (int $o) => $order[($i + $o) % $n], $offsets);
                $result[$q][$guesser] = $random->shuffleArray($targets);
            }
        }

        return $result;
    }
}
