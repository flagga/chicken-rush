import { z } from 'zod';

/**
 * Schema of the shared, versioned game configuration (docs/GAME_BALANCING.md).
 * Laravel validates the same file against the JSON Schema generated from this module.
 * All fractions are decimals (0.15 = +15 %); all prices are integer coins; durations in seconds.
 */

// Reduced from six to three attributes with more levels each (decision 2026-11-29).
/** Wing power (Flügelstärke) replaced stamina on 2026-11-30 together with the sprint key. */
export const ATTRIBUTE_IDS = ['speed', 'jump', 'wings'] as const;
export const AttributeId = z.enum(ATTRIBUTE_IDS);
export type AttributeId = z.infer<typeof AttributeId>;

// One visual template per slot (helmet, tail feathers, legs, glasses), so every item of a slot has the same shape
// and attaches the same way (decision 2026-11-29).
export const EQUIPMENT_SLOTS = ['head', 'tail', 'legs', 'glasses'] as const;
export const EquipmentSlot = z.enum(EQUIPMENT_SLOTS);
export type EquipmentSlot = z.infer<typeof EquipmentSlot>;

const id = z.string().regex(/^[a-z][a-z0-9_]*$/);
const coins = z.int().nonnegative();
const fraction = z.number().min(0).max(1);
const seconds = z.number().nonnegative();
const positive = z.number().positive();

const AttributeDefinition = z.strictObject({
  id: AttributeId,
  label: z.string().min(1),
  base: positive,
  unit: z.string().min(1),
  /** Own upper limit for this attribute's bonus (else `permanentCap`): speed is capped lower so it cannot dominate. */
  cap: fraction.optional(),
  /** Training of this attribute costs `levelPrices × factor` (rounded to 10 coins). */
  trainingPriceFactor: positive.default(1),
});

const AttributeBonuses = z.partialRecord(AttributeId, fraction);

/** Qualitative equipment abilities instead of percentage stats. */
export const ABILITY_IDS = ['iceGrip', 'glide'] as const;
export const AbilityId = z.enum(ABILITY_IDS);
export type AbilityId = z.infer<typeof AbilityId>;

const EquipmentItem = z.strictObject({
  id,
  name: z.string().min(1),
  slot: EquipmentSlot,
  price: coins,
  description: z.string().min(1),
  attributeBonuses: AttributeBonuses.default({}),
  /** Extra air jumps per ground contact (Raketenschweif). */
  airJumps: z.int().min(0).max(1).default(0),
  /** Number of opponent hits absorbed per race (Eierschalenhelm). */
  absorbHits: z.int().min(0).max(1).default(0),
  abilities: z.array(AbilityId).default([]),
});

/**
 * Special items come in three kinds only (decision 2026-11-30): attack = a thrown projectile (all share
 * `combat.projectile`, they differ only in what a hit does), defense = shield, utility = speed or jump boost.
 */
const ThrowHit = z.discriminatedUnion('kind', [
  /** Pushed back against the victim's running direction. */
  z.strictObject({ kind: z.literal('knockback'), x: positive, y: z.number().nonnegative() }),
  /** Slower for a while. */
  z.strictObject({ kind: z.literal('slow'), duration: seconds, multiplier: fraction }),
]);
const SpecialEffect = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('throw'), onHit: ThrowHit }),
  z.strictObject({ type: z.literal('shield'), duration: seconds }),
  z.strictObject({ type: z.literal('speed_boost'), duration: seconds, multiplier: positive, maxTotalMultiplier: positive }),
  /** A full jump right away, also in mid-air (rescue over a pit). */
  z.strictObject({ type: z.literal('air_jump') }),
]);
export type SpecialEffect = z.infer<typeof SpecialEffect>;

const SpecialItem = z.strictObject({
  id,
  name: z.string().min(1),
  price: coins,
  /** Colour and HUD slot group: attack orange, defense blue, utility green. */
  category: z.enum(['attack', 'defense', 'utility']),
  description: z.string().min(1),
  effect: SpecialEffect,
  /** Own ownership limit (else `maxSpecialItemQuantity`), e.g. for items that would otherwise just stack up. */
  maxQuantity: z.int().min(1).optional(),
});

const Cosmetics = z.strictObject({
  colors: z.array(z.strictObject({ id, label: z.string().min(1), hex: z.string().regex(/^#[0-9a-f]{6}$/) })).min(1),
  hairstyles: z.array(z.strictObject({ id, label: z.string().min(1) })).min(1),
  maxChickenNameLength: z.int().min(1).max(40),
});

const Physics = z.strictObject({
  tickRate: z.int().min(20).max(240),
  gravity: positive,
  /** Gravity multiplier while falling: a snappier, less floaty jump. Apex height is unaffected. */
  fallGravityMultiplier: z.number().min(1),
  maxFallSpeed: positive,
  /** Fall speed limit while gliding (Fächerschweif, jump held). */
  glideFallSpeed: positive,
  groundAcceleration: positive,
  groundDeceleration: positive,
  airAcceleration: positive,
  /** Ground acceleration/braking on ice unless the chicken has ice grip. */
  iceAcceleration: positive,
  /** With ice grip (Saugnapf-Schuhe) ice is a booster: running speed × this while on ice. */
  iceGripSpeedMultiplier: z.number().min(1),
  coyoteTime: seconds,
  jumpBuffer: seconds,
  /** Upward velocity multiplier when jump is released early; 1 disables variable jump height. */
  jumpCutMultiplier: fraction,
  respawnDelay: seconds,
  collider: z.strictObject({ width: positive, height: positive }),
});

const Combat = z.strictObject({
  itemCooldown: seconds,
  /** Flight of every thrown item: straight ahead in the facing direction, stops at walls, hits the first opponent. */
  projectile: z.strictObject({ speed: positive, range: positive }),
  knockbackProtection: seconds,
  respawnProtection: seconds,
  flap: z.strictObject({
    cooldown: seconds,
    range: positive,
    /** How many chickens one flap can hit, nearest first (decision 2026-11-29: 1, against crowd knockback chains). */
    maxTargets: z.int().min(1),
    knockbackX: positive,
    knockbackY: z.number().nonnegative(),
  }),
});

export const GameConfigSchema = z
  .strictObject({
    $schema: z.string().optional(),
    version: z.string().regex(/^\d{4}\.\d{1,2}(-[a-z0-9.]+)?$/),
    status: z.enum(['draft', 'frozen']),
    economy: z.strictObject({
      startingCoins: coins,
      rewardPerCorrectGuess: coins,
      rewardPerCompletedRound: coins,
    }),
    quiz: z.strictObject({
      rounds: z.int().positive(),
      questionsPerRound: z.int().positive(),
      targetsPerQuestion: z.int().positive(),
      optionsPerQuestion: z.int().min(2),
      minEligiblePlayers: z.int().positive(),
    }),
    attributes: z.strictObject({
      permanentCap: fraction,
      list: z.array(AttributeDefinition).length(ATTRIBUTE_IDS.length),
    }),
    training: z.strictObject({
      bonusPerLevel: fraction,
      levelPrices: z.array(coins).min(1),
    }),
    physics: Physics,
    combat: Combat,
    race: z.strictObject({
      timeLimitSeconds: positive,
      countdownSeconds: positive,
      /** Chickens pass through each other right after the start so a shared spawn point stays fair. */
      startGhostSeconds: seconds,
      /** Camera fly-over before the countdown of the real race. */
      introSeconds: seconds,
      /** After the admin start: how long the server waits for all participants to connect before the intro. */
      joinWindowSeconds: seconds,
      /** The race only ends for lack of players after nobody still racing was connected this long (reloads, network hiccups). */
      abandonGraceSeconds: z.number().min(0).default(30),
    }),
    equipment: z.array(EquipmentItem).min(1),
    /** Max units of one special item a player may own (only a sanity limit; the budget is the real limit). */
    maxSpecialItemQuantity: z.int().min(1),
    cosmetics: Cosmetics,
    specialItems: z.array(SpecialItem).min(1),
  })
  .superRefine((cfg, ctx) => {
    const attrIds = cfg.attributes.list.map((a) => a.id);
    if (new Set(attrIds).size !== attrIds.length) {
      ctx.addIssue({ code: 'custom', path: ['attributes', 'list'], message: 'attribute ids must be unique' });
    }
    const itemIds = [...cfg.equipment, ...cfg.specialItems].map((i) => i.id);
    const dup = itemIds.find((v, i) => itemIds.indexOf(v) !== i);
    if (dup) ctx.addIssue({ code: 'custom', path: ['equipment'], message: `duplicate item id ${dup}` });
    for (const slot of EQUIPMENT_SLOTS) {
      if (cfg.equipment.filter((e) => e.slot === slot).length < 2) {
        ctx.addIssue({ code: 'custom', path: ['equipment'], message: `slot ${slot} needs at least two options` });
      }
    }
    const prices = cfg.training.levelPrices;
    if (prices.some((p, i) => i > 0 && p <= prices[i - 1]!)) {
      ctx.addIssue({ code: 'custom', path: ['training', 'levelPrices'], message: 'training prices must increase' });
    }
    if (cfg.quiz.minEligiblePlayers < cfg.quiz.targetsPerQuestion + 1) {
      ctx.addIssue({ code: 'custom', path: ['quiz', 'minEligiblePlayers'], message: 'need targets + 1 players' });
    }
  });

export type GameConfigInput = z.input<typeof GameConfigSchema>;
export type GameConfig = z.output<typeof GameConfigSchema>;
export type EquipmentItem = GameConfig['equipment'][number];
export type SpecialItem = GameConfig['specialItems'][number];
export type PhysicsConfig = GameConfig['physics'];

/** Bonus limit of one attribute (its own `cap` or the shared `permanentCap`). */
export function attributeCap(config: GameConfig, id: AttributeId): number {
  return config.attributes.list.find((a) => a.id === id)?.cap ?? config.attributes.permanentCap;
}

/** Price of training level `level` (1-based) of an attribute; the API computes the same (ShopService::trainingPrice). */
export function trainingPrice(config: GameConfig, id: AttributeId, level: number): number {
  const factor = config.attributes.list.find((a) => a.id === id)?.trainingPriceFactor ?? 1;
  return Math.round((config.training.levelPrices[level - 1]! * factor) / 10) * 10;
}

/** How many of a special item one player may own. */
export function maxQuantity(config: GameConfig, item: SpecialItem): number {
  return item.maxQuantity ?? config.maxSpecialItemQuantity;
}

export function parseGameConfig(data: unknown): GameConfig {
  return GameConfigSchema.parse(data);
}
