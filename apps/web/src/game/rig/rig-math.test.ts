import { readdirSync, readFileSync } from 'node:fs';
import { parseChickenAssets, parseGameConfig, referencedTextures, resolveItem, storeAdjust, validateChickenAssets, type AnimKey } from '@chicken-rush/protocol';
import { describe, expect, it } from 'vitest';
import { animTime, placeLayer, sampleKeys, sampleTextures, worldTransforms, type BonePose } from './rig-math';

const root = new URL('../../../../../', import.meta.url);
const read = (p: string) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const assets = parseChickenAssets(read('assets/chicken/rig.json'), read('assets/chicken/animations.json'), read('assets/chicken/equipment.json'));
const config = parseGameConfig(read('packages/protocol/data/game-config.json'));
const REST: BonePose = { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 };
const key = (t: number, v: number, ease: AnimKey['ease'] = 'linear'): AnimKey => ({ t, v, ease });

describe('chicken asset files', () => {
  it('are consistent and every referenced texture exists', () => {
    const files = new Set(readdirSync(new URL('assets/chicken/textures/', root)).map((f) => f.replace(/\.png$/, '')));
    expect(validateChickenAssets(assets, files)).toEqual([]);
    expect([...referencedTextures(assets)].every((t) => files.has(t))).toBe(true);
  });

  it('have a visual for every shop item and hairstyle, each item using the template of its slot', () => {
    expect(config.equipment.filter((e) => assets.equipment.items[e.id]?.template !== e.slot).map((e) => e.id)).toEqual([]);
    expect(config.cosmetics.hairstyles.map((h) => h.id).filter((id) => !assets.equipment.hair[id])).toEqual([]);
  });

  it('resolve items from their template and store edits as per-item adjustments', () => {
    const eq = structuredClone(assets.equipment);
    const helmet = resolveItem(eq, 'sport_helmet')!;
    expect(helmet.layers.map((l) => l.texture)).toEqual(['item_sport_helmet']);
    expect(helmet.hides).toEqual(expect.arrayContaining(['comb', 'hair']));
    expect(resolveItem(eq, 'turbo_shoes')!.replaces.find((r) => r.part === 'footFront')?.texture).toBe('item_turbo_shoes_foot_front');
    expect(resolveItem(eq, 'rocket_tail')!.layers.find((l) => l.key === 'active')?.visibleIn).toEqual(['jump']);

    helmet.layers[0]!.offset = { x: 3, y: -2 };
    storeAdjust(eq, 'sport_helmet', helmet.layers[0]!);
    expect(eq.items.sport_helmet!.adjust.main).toEqual({ offset: { x: 3, y: -2 } });
    expect(eq.templates.head!.layers[0]!.offset).toEqual({ x: 0, y: 0 });
    helmet.layers[0]!.offset = { x: 0, y: 0 };
    storeAdjust(eq, 'sport_helmet', helmet.layers[0]!);
    expect(eq.items.sport_helmet!.adjust.main).toBeUndefined();
  });

  it('resolves the opened fan as a second tail replacement with its own mask', () => {
    const fan = resolveItem(assets.equipment, 'fan_tail')!;
    expect(fan.layers).toEqual([]);
    expect(fan.replaces).toMatchObject([
      { part: 'tail', texture: 'item_fan_tail_tail', mask: 'item_fan_tail_tail_mask' },
      { part: 'tail', texture: 'item_fan_tail_active', mask: 'item_fan_tail_active_mask', visibleIn: ['glide'] },
    ]);
  });
});

describe('rig math', () => {
  it('samples keyframes with holds and easing', () => {
    const keys = [key(0, 0), key(1, 10), key(2, 0, 'quadOut')];
    expect(sampleKeys(keys, -1)).toBe(0);
    expect(sampleKeys(keys, 0.5)).toBe(5);
    expect(sampleKeys(keys, 1.5)).toBeCloseTo(10 - 10 * 0.75);
    expect(sampleKeys(keys, 3)).toBe(0);
  });

  it('loops or clamps animation time and steps texture swaps', () => {
    const hit = assets.animations.animations.hit!;
    expect(animTime(hit, 10)).toBe(hit.duration);
    const run = assets.animations.animations.run!;
    expect(animTime(run, run.duration * 2.5)).toBeCloseTo(run.duration / 2);
    expect(sampleTextures(hit, 0.1).eyes).toBe('eyes_hit');
    expect(sampleTextures(hit, 0.49).eyes).toBe('eyes');
  });

  it('in the rest pose every bone sits at its pivot relative to the feet', () => {
    const world = worldTransforms(assets.rig, () => REST);
    for (const b of assets.rig.bones) {
      expect(world.get(b.id)!.x).toBeCloseTo(b.pivot.x - assets.rig.feet.x);
      expect(world.get(b.id)!.y).toBeCloseTo(b.pivot.y - assets.rig.feet.y);
    }
  });

  it('children follow a rotating parent, and attached items follow their bone', () => {
    const rig = assets.rig;
    const world = worldTransforms(rig, (id) => (id === 'legFront' ? { ...REST, rotation: 90 } : REST));
    const leg = rig.bones.find((b) => b.id === 'legFront')!;
    const foot = rig.bones.find((b) => b.id === 'footFront')!;
    const lw = world.get('legFront')!;
    const fw = world.get('footFront')!;
    // The foot (below the hip) swings to the left of the hip when the leg turns 90° clockwise.
    const below = foot.pivot.y - leg.pivot.y;
    expect(fw.x).toBeCloseTo(lw.x - below);
    expect(fw.rotation).toBeCloseTo(Math.PI / 2);
    const shoe = placeLayer(fw, foot.pivot, foot.pivot, { offset: { x: 0, y: 0 }, rotation: 0, scale: 1 });
    expect(shoe.x).toBeCloseTo(fw.x);
    expect(shoe.rotation).toBeCloseTo(Math.PI / 2);
  });
});
