import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseGameConfig, trainingPrice } from '../src/index.ts';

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

  it('has the training price ladder from GAME_BALANCING.md §3, scaled per attribute', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(training)).toEqual([60, 150, 270, 430, 630, 880, 1180, 1540, 1970, 2470]);
    expect(config.training.levelPrices.length * config.training.bonusPerLevel).toBeCloseTo(0.3);
    expect([1, 2, 3].map((l) => trainingPrice(config, 'speed', l))).toEqual([150, 230, 300]);
    expect([1, 2, 3].map((l) => trainingPrice(config, 'jump', l))).toEqual([40, 50, 70]);
  });

  // GAME_BALANCING.md §6 asks to verify the example build sums against the catalog (training with its price factor).
  it.each([
    ['Tempo', price('turbo_shoes') + price('racing_glasses') + trainingPrice(config, 'speed', 1), 1550],
    ['Gemischt', price('bunny_slippers') + price('sport_tail') + price('lucky_glasses') + trainingPrice(config, 'speed', 1) + trainingPrice(config, 'jump', 1) + trainingPrice(config, 'jump', 2), 1640],
    ['Parkour', price('rocket_tail') + price('mountain_boots') + [1, 2, 3].reduce((a, l) => a + trainingPrice(config, 'jump', l), 0), 1560],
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
