import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseGameConfig } from '../src/index.ts';

const raw = JSON.parse(readFileSync(new URL('../data/game-config.json', import.meta.url), 'utf8'));
const config = parseGameConfig(raw);

const price = (id: string) => {
  const item = [...config.equipment, ...config.specialItems].find((i) => i.id === id);
  if (!item) throw new Error(`unknown item ${id}`);
  return item.price;
};
const training = (levels: number) => config.training.levelPrices.slice(0, levels).reduce((a, b) => a + b, 0);

describe('game config', () => {
  it('matches the budget table: 100 per correct tip, 200 per completed round', () => {
    const { rewardPerCorrectGuess, rewardPerCompletedRound } = config.economy;
    const budget = (correct: number) => correct * rewardPerCorrectGuess + config.quiz.rounds * rewardPerCompletedRound;
    expect([0, 5, 8, 15, 20, 25, 30].map(budget)).toEqual([1000, 1500, 1800, 2500, 3000, 3500, 4000]);
    expect(config.quiz.rounds * config.quiz.questionsPerRound * config.quiz.targetsPerQuestion).toBe(30);
  });

  it('has the training price ladder from GAME_BALANCING.md §3', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(training)).toEqual([60, 150, 270, 430, 630, 880, 1180, 1540, 1970, 2470]);
    expect(config.training.levelPrices.length * config.training.bonusPerLevel).toBeCloseTo(0.3);
  });

  // GAME_BALANCING.md §6 asks to verify the example build sums against the catalog.
  it.each([
    ['Minimal-Speed', price('turbo_shoes') + price('corn'), 1000],
    ['Minimal-Sprung', price('mountain_boots') + price('corn'), 1000],
    ['Vielseitig', price('turbo_shoes') + price('hydration_pack') + price('racing_glasses') + price('corn') + training(1), 2060],
    ['Parkour', price('mountain_boots') + price('rocket_pack') + price('lucky_glasses') + training(3) + price('angel_feather'), 2720],
    ['Chaos', price('turbo_shoes') + price('eggshell_helmet') + 3 * price('egg') + 2 * price('banana') + 2 * price('cluck_bomb') + price('bubble'), 3450],
    ['Speed-Max', price('turbo_shoes') + training(7) + price('hydration_pack') + price('nitro') + price('corn'), 3130],
  ])('example build %s costs %i', (_name, total, expected) => {
    expect(total).toBe(expected);
  });

  it('rejects unknown keys, duplicate ids and non-integer prices', () => {
    expect(() => parseGameConfig({ ...raw, extra: 1 })).toThrow();
    expect(() => parseGameConfig({ ...raw, equipment: [...raw.equipment, raw.equipment[0]] })).toThrow(/duplicate item id/);
    const badPrice = structuredClone(raw);
    badPrice.equipment[0].price = 10.5;
    expect(() => parseGameConfig(badPrice)).toThrow();
  });
});
