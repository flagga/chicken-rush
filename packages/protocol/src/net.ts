import { z } from 'zod';

/** Message names between browser and game server. */
export const MSG = {
  input: 'input',
  start: 'admin:start',
  ping: 'ping',
  pong: 'pong',
  welcome: 'welcome',
  roster: 'roster',
  snapshot: 'snap',
  self: 'self',
  results: 'results',
} as const;

/** Buttons packed into one integer per input message. */
/** Buttons packed into one integer per input message (bit 8 was the sprint key, removed 2026-11-30). */
export const INPUT_BITS = { left: 1, right: 2, jump: 4, flap: 16 } as const;

/**
 * The only thing a client may send while racing: buttons for one tick, never positions, speeds or results.
 * Strict: unknown keys (e.g. a forged `x`) make the message invalid and it is dropped.
 */
export const InputMessageSchema = z.strictObject({
  s: z.int().min(0).max(2 ** 31 - 1),
  b: z.int().min(0).max(31),
  i: z.string().regex(/^[a-z][a-z0-9_]*$/).max(32).optional(),
});
export type InputMessage = z.infer<typeof InputMessageSchema>;

/** Bit flags in snapshot entries. */
export const PLAYER_FLAGS = {
  grounded: 1,
  facingLeft: 2,
  dead: 8,
  finished: 16,
  disconnected: 32,
  gliding: 64,
  protected: 128,
  bubble: 256,
  shield: 512,
  knockback: 1024,
  nitro: 2048,
  slowed: 4096,
  parachute: 8192,
} as const;

/** Dev-only ticket request (ALLOW_DEV_TICKETS=1): lets testers join without Laravel until M6. */
export const DevTicketRequestSchema = z.strictObject({
  name: z.string().trim().min(1).max(30),
  admin: z.boolean().default(false),
  training: z.record(z.string(), z.int().min(0)).default({}),
  equipped: z.array(z.string()).max(4).default([]),
  inventory: z.record(z.string(), z.int().min(0).max(99)).default({}),
});
export type DevTicketRequest = z.input<typeof DevTicketRequestSchema>;

/** Public look of a chicken; part of the race snapshot (builds become public only at the start). */
export const AppearanceSchema = z.strictObject({
  chickenName: z.string().min(1).max(40),
  color: z.string().max(20),
  hair: z.string().max(20),
  equipment: z.array(z.string().max(40)).max(4),
});
export type AppearanceData = z.infer<typeof AppearanceSchema>;

/** Laravel → game server: the frozen participants of one race (internal API, service-authenticated). */
export const RaceSetupSchema = z.strictObject({
  raceId: z.string().regex(/^race-\d+$/),
  levelId: z.string().min(1).max(64),
  configHash: z.string().length(64),
  entries: z
    .array(
      z.strictObject({
        id: z.string().min(1).max(64),
        name: z.string().min(1).max(40),
        loadout: z.strictObject({ training: z.record(z.string(), z.int().min(0)), equipped: z.array(z.string()).max(4) }),
        inventory: z.record(z.string(), z.int().min(0).max(99)),
        appearance: AppearanceSchema,
      }),
    )
    .min(1)
    .max(64),
});
export type RaceSetup = z.infer<typeof RaceSetupSchema>;
