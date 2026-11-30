<?php

namespace App\Services;

use App\Models\Event;
use App\Models\Player;
use App\Models\Race;
use Illuminate\Support\Facades\DB;

/**
 * The stall chronicle (GAME_DESIGN §10, docs/UX_PLAN.md §4): the awards of the day and each player's own page. Only
 * counts what really happened; ties give several winners; nothing is invented when data is missing.
 */
class ChronicleService
{
    /** At least this many guesses about a chicken before it can be the Mystery-Huhn. */
    public const MYSTERY_MIN_GUESSES = 3;

    public function __construct(private readonly QuizService $quiz, private readonly RaceService $races, private readonly ChickenLooks $looks) {}

    /** @return array<string, mixed> */
    public function build(Event $event, Player $me, ?Race $race): array
    {
        $players = $event->players()->whereNotNull('claimed_at')->get(['id', 'name'])->keyBy('id');
        $names = $players->pluck('name', 'id')->all();
        $looks = $this->looks->of($names);
        $results = $race ? collect($this->races->results($race))->keyBy('playerId') : collect();
        // In the chronicle every chicken looks the way it ran (with its equipment); others as in the stall.
        $who = function (int $id) use ($names, $looks, $results): array {
            $r = $results[$id] ?? null;
            $look = $r['appearance'] ?? null;

            return [
                'name' => $names[$id] ?? '?',
                'chickenName' => $look['chickenName'] ?? $looks[$id]['chickenName'] ?? ($names[$id] ?? '?'),
                'look' => ['color' => $look['color'] ?? $looks[$id]['color'] ?? 'white', 'hair' => $look['hair'] ?? $looks[$id]['hair'] ?? 'comb', 'equipment' => $look['equipment'] ?? []],
            ];
        };

        $guesses = DB::table('quiz_guesses as g')
            ->join('quiz_assignments as a', 'a.id', '=', 'g.assignment_id')
            ->join('questions as q', 'q.id', '=', 'a.question_id')
            ->where('q.event_id', $event->id)
            ->get(['a.guesser_id', 'a.target_id', 'a.question_id', 'g.option_id', 'g.correct']);
        $answers = DB::table('personal_answers as p')->join('questions as q', 'q.id', '=', 'p.question_id')->where('q.event_id', $event->id)->get(['p.player_id', 'p.question_id', 'p.option_id']);
        $options = DB::table('question_options as o')->join('questions as q', 'q.id', '=', 'o.question_id')->where('q.event_id', $event->id)->pluck('o.label', 'o.id');

        $awards = array_values(array_filter([
            $this->golden($results, $who),
            $this->oberhuhn($event, $who),
            $this->mystery($guesses, $who),
            $this->brainCell($answers, $who),
            $this->mainstream($answers, $who),
            $this->collectiveError($guesses, $answers, $options, $who),
            $this->most($results, $who, 'deaths', 'scrambled', '🍳', 'Rührei-Huhn', fn ($n) => "{$n}× Rührei im großen Lauf – und trotzdem weitergelaufen."),
            $this->most($results, $who, 'hitsDealt', 'brawler', '🥚', 'Stallrüpel', fn ($n) => "{$n} Treffer verteilt. Niemand war vor diesem Huhn sicher."),
        ]));

        $mine = $guesses->where('target_id', $me->id)->where('correct', true)->groupBy('guesser_id')->map->count()->sortDesc();
        $best = $mine->isEmpty() ? [] : $mine->filter(fn ($n) => $n === $mine->first())->keys()->map(fn ($id) => $who((int) $id) + ['correct' => $mine->first()])->values()->all();
        $board = collect($this->quiz->leaderboard($event))->keyBy('playerId');
        $result = $results[$me->id] ?? null;

        return [
            'awards' => $awards,
            'me' => $who($me->id) + [
                'quizRank' => $board[$me->id]['rank'] ?? null,
                'correct' => $board[$me->id]['correct'] ?? 0,
                'answered' => $board[$me->id]['answered'] ?? 0,
                'place' => $result && $result['status'] === 'finished' ? $result['rank'] : null,
                'finishMs' => $result['finishMs'] ?? null,
                'deaths' => $result['deaths'] ?? null,
                'hitsDealt' => $result['hitsDealt'] ?? null,
                'knowsYouBest' => $best,
                'titles' => array_values(array_map(fn ($a) => $a['title'], array_filter($awards, fn ($a) => in_array($me->name, array_column($a['winners'], 'name'), true)))),
            ],
        ];
    }

    private function award(string $id, string $emoji, string $title, string $text, array $winners): array
    {
        return ['id' => $id, 'emoji' => $emoji, 'title' => $title, 'text' => $text, 'winners' => $winners];
    }

    private function golden($results, callable $who): ?array
    {
        $first = $results->first(fn ($r) => $r['status'] === 'finished' && $r['rank'] === 1);
        if (! $first) {
            return null;
        }
        $t = $first['finishMs'] / 1000;

        return $this->award('golden', '👑', 'Das Goldene Huhn', sprintf('Als Erstes im Goldenen Nest – nach %d:%05.2f Minuten.', intdiv((int) $t, 60), fmod($t, 60)), [$who($first['playerId'])]);
    }

    private function oberhuhn(Event $event, callable $who): ?array
    {
        $board = collect($this->quiz->leaderboard($event))->where('rank', 1)->where('correct', '>', 0);
        if ($board->isEmpty()) {
            return null;
        }
        $n = $board->first()['correct'];

        return $this->award('oberhuhn', '🪜', 'Oberhuhn', "{$n} richtige Tipps. Dieses Huhn kennt den Stall wie kein anderes.", $board->map(fn ($e) => $who($e['playerId']))->values()->all());
    }

    private function mystery($guesses, callable $who): ?array
    {
        $stats = $guesses->groupBy('target_id')->filter(fn ($g) => $g->count() >= self::MYSTERY_MIN_GUESSES)->map(fn ($g) => ['n' => $g->count(), 'ok' => $g->where('correct', true)->count()]);
        if ($stats->isEmpty()) {
            return null;
        }
        $low = $stats->map(fn ($s) => $s['ok'] / $s['n'])->min();
        $winners = $stats->filter(fn ($s) => abs($s['ok'] / $s['n'] - $low) < 1e-9);
        $s = $winners->first();
        $pct = (int) round($low * 100);

        return $this->award('mystery', '🕵️', 'Mystery-Huhn', "Nur {$pct} % der Tipps über dieses Huhn stimmten ({$s['ok']} von {$s['n']}). Ein echtes Rätsel.", $winners->keys()->map(fn ($id) => $who((int) $id))->values()->all());
    }

    private function brainCell($answers, callable $who): ?array
    {
        $by = $answers->groupBy('player_id')->map(fn ($a) => $a->pluck('option_id', 'question_id')->all());
        $ids = $by->keys()->all();
        $best = 0;
        $pairs = [];
        for ($i = 0; $i < count($ids); $i++) {
            for ($j = $i + 1; $j < count($ids); $j++) {
                $same = count(array_intersect_assoc($by[$ids[$i]], $by[$ids[$j]]));
                if ($same > $best) {
                    $best = $same;
                    $pairs = [[$ids[$i], $ids[$j]]];
                } elseif ($same === $best && $same > 0) {
                    $pairs[] = [$ids[$i], $ids[$j]];
                }
            }
        }
        if ($best === 0 || count($pairs) > 3) {
            return null;
        }
        $total = $answers->pluck('question_id')->unique()->count();
        $people = collect($pairs)->flatten()->unique()->map(fn ($id) => $who((int) $id))->values()->all();

        return $this->award('braincell', '🧠', 'Eine Gehirnzelle für zwei', "{$best} von {$total} gleichen Antworten im Stallbuch. Verdächtig.", $people);
    }

    private function mainstream($answers, callable $who): ?array
    {
        $majority = $answers->groupBy('question_id')->map(function ($a) {
            $counts = $a->countBy('option_id');

            return $counts->filter(fn ($n) => $n === $counts->max())->keys()->all();
        });
        $score = $answers->groupBy('player_id')->map(fn ($a) => $a->filter(fn ($x) => in_array($x->option_id, $majority[$x->question_id], false))->count());
        if ($score->isEmpty() || $score->max() === 0) {
            return null;
        }
        $max = $score->max();
        $total = $answers->pluck('question_id')->unique()->count();

        return $this->award('mainstream', '🐑', 'Mainstream-Huhn', "{$max} von {$total} Antworten wie die Mehrheit im Stall.", $score->filter(fn ($n) => $n === $max)->keys()->map(fn ($id) => $who((int) $id))->values()->all());
    }

    private function collectiveError($guesses, $answers, $options, callable $who): ?array
    {
        $wrong = $guesses->where('correct', false)->groupBy(fn ($g) => "{$g->target_id}:{$g->question_id}:{$g->option_id}")->map->count();
        if ($wrong->isEmpty() || $wrong->max() < 2) {
            return null;
        }
        $key = $wrong->sortDesc()->keys()->first();
        [$target, $question, $option] = array_map('intval', explode(':', $key));
        $actual = $answers->first(fn ($a) => $a->player_id === $target && $a->question_id === $question)?->option_id;
        $n = $wrong[$key];

        return $this->award('error', '🙈', 'Kollektiver Irrtum', "{$n}× getippt: „{$options[$option]}“. Gewählt hatte dieses Huhn aber „".($options[$actual] ?? '?').'“.', [$who($target)]);
    }

    private function most($results, callable $who, string $field, string $id, string $emoji, string $title, callable $text): ?array
    {
        $max = $results->max($field);
        if (! $max) {
            return null;
        }

        return $this->award($id, $emoji, $title, $text($max), $results->filter(fn ($r) => $r[$field] === $max)->keys()->map(fn ($pid) => $who((int) $pid))->values()->all());
    }
}
