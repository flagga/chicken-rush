import Phaser from 'phaser';
import { NO_RACE_INPUT, type RaceInput } from '@chicken-rush/game-core';

/**
 * Keyboard → per-tick input. Short taps between two ticks still count (latched), focus loss releases every key,
 * and the browser does not scroll while playing. Controls per GAME_DESIGN §7.
 */
export class KeyboardInput {
  private readonly keys: Record<'left' | 'right' | 'a' | 'd' | 'jump' | 'sprint' | 'flap', Phaser.Input.Keyboard.Key>;
  private jumpLatch = false;
  private flapLatch = false;
  private itemLatch: number | null = null;

  constructor(private readonly scene: Phaser.Scene) {
    const kb = scene.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = {
      left: kb.addKey(K.LEFT),
      right: kb.addKey(K.RIGHT),
      a: kb.addKey(K.A),
      d: kb.addKey(K.D),
      jump: kb.addKey(K.SPACE),
      sprint: kb.addKey(K.SHIFT),
      flap: kb.addKey(K.F),
    };
    kb.addCapture([K.SPACE, K.UP, K.DOWN, K.LEFT, K.RIGHT, K.TAB]);
    this.keys.jump.on('down', () => (this.jumpLatch = true));
    this.keys.flap.on('down', () => (this.flapLatch = true));
    const digits = [K.ONE, K.TWO, K.THREE, K.FOUR, K.FIVE, K.SIX, K.SEVEN, K.EIGHT, K.NINE];
    digits.forEach((code, i) => kb.addKey(code).on('down', () => (this.itemLatch = i)));

    const release = () => this.release();
    const onVisibility = () => document.hidden && this.release();
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', onVisibility);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', onVisibility);
    });
  }

  onKey(key: keyof typeof Phaser.Input.Keyboard.KeyCodes, handler: () => void): void {
    this.scene.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes[key]).on('down', handler);
  }

  /** Buttons for one tick. `itemForSlot` maps the pressed number key to an item id (or null if the slot is empty). */
  sample(itemForSlot: (slot: number) => string | null = () => null): RaceInput {
    const k = this.keys;
    const input: RaceInput = {
      ...NO_RACE_INPUT,
      left: k.left.isDown || k.a.isDown,
      right: k.right.isDown || k.d.isDown,
      jump: k.jump.isDown || this.jumpLatch,
      sprint: k.sprint.isDown,
      flap: k.flap.isDown || this.flapLatch,
      item: this.itemLatch !== null ? itemForSlot(this.itemLatch) : null,
    };
    this.jumpLatch = false;
    this.flapLatch = false;
    this.itemLatch = null;
    return input;
  }

  private release(): void {
    this.scene.input.keyboard?.resetKeys();
    this.jumpLatch = false;
    this.flapLatch = false;
    this.itemLatch = null;
  }
}
