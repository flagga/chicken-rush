<?php

namespace App\Services;

use App\Models\Event;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/** The single event of this installation; created on first use with default questions and rounds. */
final class EventSetup
{
    public function __construct(private readonly GameConfig $config) {}

    public function current(): Event
    {
        return Event::query()->first() ?? $this->ensureEvent();
    }

    public function ensureEvent(): Event
    {
        return DB::transaction(function () {
            $existing = Event::query()->first();
            if ($existing) {
                return $existing;
            }
            // Explicit state: a DB default would only be visible after a refresh.
            $event = Event::create(['name' => 'Chicken Rush', 'state' => Event::SETUP, 'config_version' => $this->config->version()]);
            $perRound = $this->config->data['quiz']['questionsPerRound'];
            foreach (require database_path('data/default-questions.php') as $i => [$prompt, $options]) {
                $question = $event->questions()->create([
                    'position' => $i + 1,
                    'round_index' => intdiv($i, $perRound) + 1,
                    'prompt' => $prompt,
                ]);
                foreach ($options as $j => $label) {
                    $question->options()->create(['position' => $j + 1, 'label' => $label]);
                }
            }
            for ($r = 1; $r <= $this->config->data['quiz']['rounds']; $r++) {
                $event->rounds()->create(['index' => $r]);
            }

            return $event->refresh();
        });
    }

    /**
     * Event day and local release times ("10:00") in the event time zone; stored as UTC.
     *
     * @param  list<string>  $roundTimes
     */
    public function schedule(Event $event, string $date, array $roundTimes, ?string $raceTime): void
    {
        $at = fn (string $time) => CarbonImmutable::createFromFormat('Y-m-d H:i', "{$date} {$time}", $event->timezone)->utc();
        DB::transaction(function () use ($event, $date, $roundTimes, $raceTime, $at) {
            $event->update(['event_date' => $date, 'race_planned_at' => $raceTime ? $at($raceTime) : null]);
            foreach ($event->rounds as $round) {
                $time = $roundTimes[$round->index - 1] ?? null;
                $round->update(['opens_at' => $time ? $at($time) : null]);
            }
        });
    }
}
