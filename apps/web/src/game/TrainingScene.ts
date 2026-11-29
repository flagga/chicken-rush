import Phaser from 'phaser';
import { preloadChickenAtlas } from './rig/ChickenRig';
import { addPlayer, clonePlayer, createWorld, stepWorld, type CompiledLevel, type Loadout, type PlayerState, type RaceEvent, type RaceWorld } from '@chicken-rush/game-core';
import type { GameConfig } from '@chicken-rush/protocol';
import type { Appearance } from './appearance';
import { KeyboardInput } from './keyboard';
import { ChickenView, drawCheckpoints, drawDynamic, drawStaticLevel } from './render';

export interface TrainingSetup {
  config: GameConfig;
  level: CompiledLevel;
  loadout: Loadout;
  /** Copy of the real special items; using them here never touches the real inventory. */
  inventory: Record<string, number>;
  appearance: Appearance;
}

const DUMMY_X = [700, 1250, 2560];
const ME = 'you';

/**
 * Solo training (GAME_DESIGN §6): the same race world as the server, locally, with the real build, a copy of the
 * item inventory and standing dummy chickens to try offensive items on. No coins, no real consumption.
 */
export class TrainingScene extends Phaser.Scene {
  private setup!: TrainingSetup;
  private world!: RaceWorld;
  private prev!: PlayerState;
  private keyboard!: KeyboardInput;
  private accumulator = 0;
  private started = false;
  private me!: ChickenView;
  private dummies = new Map<string, ChickenView>();
  private eggs = new Map<number, Phaser.GameObjects.Arc>();
  private dynamic!: Phaser.GameObjects.Graphics;
  private checkpointGfx!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Text;
  private staminaBar!: Phaser.GameObjects.Graphics;
  private banner!: Phaser.GameObjects.Text;
  private feed: Array<{ text: string; until: number }> = [];
  private feedText!: Phaser.GameObjects.Text;
  private lookAhead = 0;
  private page = 0;
  private bananas = new Map<number, Phaser.GameObjects.Ellipse>();
  private chute!: Phaser.GameObjects.Arc;

  constructor() {
    super('training');
  }

  preload(): void {
    preloadChickenAtlas(this);
  }

  init(data: { setup: TrainingSetup }): void {
    this.setup = data.setup;
  }

  create(): void {
    const { level, config } = this.setup;
    this.cameras.main.setBounds(0, 0, level.level.bounds.width, level.level.bounds.height);
    this.cameras.main.setBackgroundColor('#bfe6ff');
    drawStaticLevel(this, level);
    this.checkpointGfx = this.add.graphics();
    this.dynamic = this.add.graphics();
    const style = { fontFamily: 'monospace', fontSize: '14px', color: '#1b1b1b' };
    this.hud = this.add.text(12, 10, '', style).setScrollFactor(0).setDepth(10);
    this.staminaBar = this.add.graphics().setScrollFactor(0).setDepth(10);
    this.feedText = this.add.text(this.scale.width - 12, 10, '', { ...style, align: 'right', fontSize: '13px' }).setOrigin(1, 0).setScrollFactor(0).setDepth(10);
    this.banner = this.add
      .text(this.scale.width / 2, 90, '', { fontFamily: 'sans-serif', fontSize: '26px', color: '#1b1b1b', backgroundColor: '#fff8e1', padding: { x: 16, y: 8 } })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(10);
    this.keyboard = new KeyboardInput(this);
    this.keyboard.onKey('R', () => this.reset());
    this.keyboard.onKey('TAB', () => (this.page = (this.page + 1) % Math.max(1, Math.ceil(this.allSlots().length / 9))));
    this.chute = this.add.arc(0, 0, 22, 180, 360, false, 0xff7043).setDepth(6).setVisible(false);
    this.me = new ChickenView(this, 0xffffff, config.attributes.list[0]!.base, 'Du', { config, appearance: this.setup.appearance });
    this.cameras.main.startFollow(this.me.container, true, 0.15, 0.12, 0, 40);
    this.reset();
  }

  private reset(): void {
    const { config, level, loadout, inventory } = this.setup;
    this.world = createWorld(config, level);
    addPlayer(this.world, { id: ME, name: 'Du', loadout, inventory: { ...inventory } });
    DUMMY_X.forEach((x, i) => {
      const d = addPlayer(this.world, { id: `dummy-${i}`, name: 'Dummy', loadout: { training: {}, equipped: [] }, inventory: {} });
      d.state.x = x;
    });
    // Training starts immediately: no countdown, no start ghost phase for the dummies.
    this.world.phase = 'running';
    this.world.startTick = -Math.ceil(config.race.startGhostSeconds * config.physics.tickRate);
    this.prev = clonePlayer(this.me$.state);
    this.started = false;
    this.accumulator = 0;
    this.feed = [];
    this.banner.setText('Laufen oder springen zum Starten · R = Neustart, Items wieder voll').setVisible(true);
  }

  private get me$() {
    return this.world.players.find((p) => p.id === ME)!;
  }

  private allSlots(): string[] {
    return this.setup.config.specialItems.map((s) => s.id).filter((id) => (this.setup.inventory[id] ?? 0) > 0);
  }

  /** Same paging as in the race: keys 1–9, Tab flips to the next nine. */
  private slots(): string[] {
    return this.allSlots().slice(this.page * 9, this.page * 9 + 9);
  }

  override update(_t: number, deltaMs: number): void {
    const dtMs = 1000 / this.setup.config.physics.tickRate;
    this.accumulator += Math.min(deltaMs, 250);
    const slots = this.slots();
    while (this.accumulator >= dtMs) {
      this.accumulator -= dtMs;
      const input = this.keyboard.sample((i) => slots[i] ?? null);
      if (!this.started && (input.left || input.right || input.jump)) this.started = true;
      if (!this.started) continue;
      this.prev = clonePlayer(this.me$.state);
      stepWorld(this.world, new Map([[ME, input]]));
      this.onEvents(this.world.events);
      this.world.events = [];
    }
    this.renderFrame(this.started ? this.accumulator / dtMs : 1, deltaMs / 1000);
  }

  private renderFrame(alpha: number, dt: number): void {
    const { config, level } = this.setup;
    const { width: cw, height: ch } = config.physics.collider;
    const me = this.me$;
    const p = me.state;
    const jump = Math.abs(p.x - this.prev.x) > 100 || Math.abs(p.y - this.prev.y) > 100;
    const x = jump ? p.x : Phaser.Math.Linear(this.prev.x, p.x, alpha);
    const y = jump ? p.y : Phaser.Math.Linear(this.prev.y, p.y, alpha);
    const c = me.combat;
    this.me.update({ feetX: x + cw / 2, feetY: y + ch, vx: p.vx, vy: p.vy, facing: p.facing, grounded: p.grounded, sprinting: p.sprinting, gliding: p.gliding, dead: p.status === 'dead', celebrating: p.status === 'finished', bubble: c.bubble > 0, shield: c.shield > 0, knockback: c.knockback > 0 }, dt);
    const ratio = Math.min(1.6, Math.abs(p.vx) / me.ctx.stats.speed);
    this.lookAhead = Phaser.Math.Linear(this.lookAhead, p.facing * 140 * Math.min(1, ratio + 0.3), Math.min(1, dt * 2.5));
    this.cameras.main.setFollowOffset(-this.lookAhead, 40);

    for (const d of this.world.players.filter((pl) => pl.id !== ME)) {
      let view = this.dummies.get(d.id);
      if (!view) {
        view = new ChickenView(this, 0xbdbdbd, config.attributes.list[0]!.base, 'Dummy');
        this.dummies.set(d.id, view);
      }
      const s = d.state;
      view.update({ feetX: s.x + cw / 2, feetY: s.y + ch, vx: s.vx, vy: s.vy, facing: -1, grounded: s.grounded, sprinting: false, gliding: false, dead: s.status === 'dead', knockback: d.combat.knockback > 0 }, dt);
    }

    const live = new Set<number>();
    for (const e of this.world.projectiles) {
      live.add(e.id);
      const egg = this.eggs.get(e.id) ?? this.add.circle(e.x, e.y, 6, 0xfff8e1).setStrokeStyle(2, 0x8d6e63).setDepth(7);
      this.eggs.set(e.id, egg.setPosition(e.x, e.y));
    }
    this.chute.setVisible(c.parachute > 0).setPosition(x + cw / 2, y + ch - 58);
    const liveTraps = new Set<number>();
    for (const t of this.world.traps) {
      liveTraps.add(t.id);
      if (!this.bananas.has(t.id)) this.bananas.set(t.id, this.add.ellipse(t.x, t.y + 6, 24, 10, 0xffeb3b).setStrokeStyle(2, 0x9e9d24).setDepth(4));
    }
    for (const [id, b] of this.bananas) {
      if (liveTraps.has(id)) continue;
      b.destroy();
      this.bananas.delete(id);
    }
    for (const [id, egg] of this.eggs) {
      if (live.has(id)) continue;
      egg.destroy();
      this.eggs.delete(id);
    }

    drawDynamic(this.dynamic, level, (this.world.tick - 1 + alpha) / config.physics.tickRate);
    drawCheckpoints(this.checkpointGfx, level, p.checkpoint);

    const rate = config.physics.tickRate;
    // The world starts at tick 0 with the first key press; startTick is only shifted to skip the ghost phase.
    const elapsed = (p.finishTick ?? this.world.tick) / rate;
    const slots = this.slots();
    this.hud.setText([
      `Zeit ${this.started ? elapsed.toFixed(2) : '0.00'} s   Checkpoint ${p.checkpoint}/${level.level.checkpoints.length}   Abstürze ${p.deaths}`,
      `Flügel (F) ${c.flapCooldown > 0 ? c.flapCooldown.toFixed(1) + ' s' : 'bereit'}   Training: nichts wird verbraucht`,
      slots.length
        ? slots.map((id, i) => `${i + 1}:${config.specialItems.find((s) => s.id === id)!.name}×${me.inventory[id] ?? 0}`).join('  ') + (this.allSlots().length > 9 ? '  [Tab: weitere]' : '')
        : 'Keine Spezialitems – im Shop kaufen',
    ].join('\n'));
    const max = me.ctx.stats.stamina;
    this.staminaBar.clear().fillStyle(0x000000, 0.25).fillRect(12, 70, 200, 10).fillStyle(p.exhausted ? 0xe53935 : 0x43a047).fillRect(12, 70, (200 * p.stamina) / max, 10);
    if (p.status === 'finished') this.banner.setText(`Ziel! ${elapsed.toFixed(2)} s – R für Neustart`).setVisible(true);
    else if (this.started) this.banner.setVisible(false);
    const now = this.time.now;
    this.feed = this.feed.filter((l) => l.until > now);
    this.feedText.setText(this.feed.map((l) => l.text).join('\n'));
  }

  private onEvents(events: RaceEvent[]): void {
    for (const e of events) {
      let text = '';
      if (e.type === 'hit') text = e.by === ME ? `Treffer gegen Dummy (${e.source === 'egg' ? 'Ei' : 'Flügel'})` : '';
      else if (e.type === 'item' && e.id === ME) text = `${this.setup.config.specialItems.find((s) => s.id === e.item)?.name} benutzt`;
      else if (e.type === 'death' && e.id === ME) text = 'Rührei! Zurück zum Checkpoint';
      else if (e.type === 'flap' && e.id === ME) this.me.flapAttack();
      if (text) this.feed.push({ text, until: this.time.now + 3000 });
    }
    this.feed = this.feed.slice(-5);
  }
}
