import { parseChickenAssets, validateChickenAssets, type ChickenAssets } from '@chicken-rush/protocol';
import rig from '../../../../../assets/chicken/rig.json';
import animations from '../../../../../assets/chicken/animations.json';
import equipment from '../../../../../assets/chicken/equipment.json';

/** The project's chicken asset definitions (rig, animations, equipment visuals), validated at load. */
export const chickenAssets: ChickenAssets = parseChickenAssets(rig, animations, equipment);

const issues = validateChickenAssets(chickenAssets);
if (issues.length) console.error('chicken asset definitions invalid:', issues);

/** Deep copy for editing in the asset preview without touching the game's instance. */
export function cloneAssets(a: ChickenAssets = chickenAssets): ChickenAssets {
  return structuredClone(a);
}
