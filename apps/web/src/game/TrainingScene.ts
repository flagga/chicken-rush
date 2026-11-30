import Phaser from 'phaser';
import { preloadChickenAtlas } from './rig/ChickenRig';
import { addPlayer, clonePlayer, createWorld, stepWorld, type CompiledLevel, type Loadout, type PlayerState, type RaceEvent, type RaceWorld } from '@chicken-rush/game-core';
import type { GameConfig } from '@chicken-rush/protocol';
import type { Appearance } from './appearance';
import { KeyboardInput } from './keyboard';
import { ChickenView } from './render';
import { LevelView, preloadLevelArt } from './level/LevelView';
import { CombatView } from './CombatView';
import { confetti, preloadFx } from './fx';
import { Hud } from './Hud';
import { finishSound, preloadSfx } from '../audio';
import { CameraLook, setupCamera } from './view';

export interface TrainingSetup {
  config: GameConfig;
  level: CompiledLevel;
  loadout: Loadout;
  /** Copy of the real special items; using them here never touches the real inventory. */
  inventory: Record<string, number>;
  appearance: Appearance;
}

/** Dummy chickens on the training ground (TRAINING_DUMMIES in scripts/levels/training.ts, tile x × 32). */
const DUMMY_X = [22, 38, 77].map((t) => t * 32);
const ME = 'you';

/**
 * Solo training (GAME_DESIGN §6): the same race world as the server, locally, with the real build, a copy of the
 * item inventory and standing dummy chickens to throw eggs and flap at. No coins, no real consumption.
 */
export class TrainingScene extends Phaser.Scene {
  private setup!: TrainingSetup;
  private world!: RaceWorld;
  private prev!: PlayerState;
  private keyboard!: KeyboardInput;
  private accumulator = 0;
  private started = false;
  private finished = false;
  private me!: ChickenView;
  private dummies = new Map<string, ChickenView>();
  private combat!: CombatView;
  private levelView!: LevelView;
  private hud!: Hud;
  private feed: Array<{ text: string; until: number }> = [];
  private readonly look = new CameraLook();

  constructor() {
    super('training');
  }

  preload(): void {
    preloadChickenAtlas(this);
    preloadLevelArt(this);
    preloadFx(this, this.setup.config.specialItems.map((s) => s.id));
  }

  init(data: { setup: TrainingSetup }): void {
    this.setup = data.setup;
  }

  create(): void {
    const { level, config } = this.setup;
    setupCamera(this, level.level.bounds).setBackgroundColor('#bfe6ff');
    this.levelView = new LevelView(this, level);
    preloadSfx();
    this.hud = new Hud(this, { items: true, progress: true });
    this.keyboard = new KeyboardInput(this);
    this.keyboard.onKey('R', () => this.reset());
    this.me = new ChickenView(this, 0xffffff, config.attributes.list[0]!.base, 'Du', { config, appearance: this.setup.appearance }, { local: true });
    this.combat = new CombatView(this, config, (id) => (id === ME ? this.me : this.dummies.get(id)));
    this.me.showArrow(true);
    this.cameras.main.startFollow(this.me.container, false, 0.15, 0.12, 0, 40);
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
    this.finished = false;
    this.accumulator = 0;
    this.feed = [];
    this.hud.resetFinish();
    this.hud.showKeys(true, this.slots());
    this.cameras.main.centerOn(this.prev.x, this.prev.y);
  }

  private get me$() {
    return this.world.players.find((p) => p.id === ME)!;
  }

  /** Same keys as in the race: one fixed slot per special item (1–5). */
  private slots(): string[] {
    return this.setup.config.specialItems.map((s) => s.id);
  }

  override update(_t: number, deltaMs: number): void {
    const dtMs = 1000 / this.setup.config.physics.tickRate;
    this.accumulator += Math.min(deltaMs, 250);
    const slots = this.slots();
    while (this.accumulator >= dtMs) {
      this.accumulator -= dtMs;
      const input = this.keyboard.sample((i) => slots[i] ?? null);
      if (!this.started && (input.left || input.right || input.jump)) {
        this.started = true;
        this.hud.showKeys(false);
      }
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
    this.me.update(
      { feetX: x + cw / 2, feetY: y + ch, vx: p.vx, vy: p.vy, facing: p.facing, grounded: p.grounded, gliding: p.gliding, dead: p.status === 'dead', celebrating: p.status === 'finished', shield: c.shield > 0, protected: c.protection > 0, knockback: c.knockback > 0, nitro: c.nitro > 0, slowed: c.slowed > 0 },
      dt,
    );
    const o = this.look.update(p, me.ctx.stats.speed, dt);
    this.cameras.main.setFollowOffset(-o.x, -o.y);
    this.look.respawn(this.cameras.main, p.status === 'dead', { x: x + cw / 2 + o.x, y: y + ch + o.y });

    for (const d of this.world.players.filter((pl) => pl.id !== ME)) {
      let view = this.dummies.get(d.id);
      if (!view) {
        view = new ChickenView(this, 0xe3c27a, config.attributes.list[0]!.base, 'Strohpuppe');
        this.dummies.set(d.id, view);
      }
      const s = d.state;
      view.update({ feetX: s.x + cw / 2, feetY: s.y + ch, vx: s.vx, vy: s.vy, facing: -1, grounded: s.grounded, gliding: false, dead: s.status === 'dead', knockback: d.combat.knockback > 0, slowed: d.combat.slowed > 0 }, dt);
    }
    this.combat.sync(this.world.projectiles);

    this.levelView.update((this.world.tick - 1 + alpha) / config.physics.tickRate);
    this.levelView.setCheckpoints(p.checkpoint);

    const rate = config.physics.tickRate;
    // The world starts at tick 0 with the first key press; startTick is only shifted to skip the ghost phase.
    const elapsed = this.started ? (p.finishTick ?? this.world.tick) / rate : 0;
    const slots = this.slots();
    const owned = slots.some((id) => (this.setup.inventory[id] ?? 0) > 0);
    this.hud.time(elapsed);
    this.hud.info(p.deaths > 0 ? `💀 ${p.deaths}` : '');
    const { spawn, finish } = level.level;
    const ratio = (px: number) => (px - spawn.x) / (finish.x - spawn.x || 1);
    this.hud.progress([{ ratio: ratio(x + cw / 2), color: 0xffd54f, me: true }], level.level.checkpoints.map((cp) => ratio(cp.spawn.x)));
    this.hud.items(
      slots.map((id, i) => ({ id, kind: config.specialItems[i]!.category, key: String(i + 1), count: me.inventory[id] ?? 0 })),
      { cooldown: c.flapCooldown, max: config.combat.flap.cooldown / me.ctx.stats.wingPower },
    );
    this.hud.corner(owned ? 'Training: Items werden nicht verbraucht · R = Neustart' : 'Keine Spezialitems – im Shop kaufen · R = Neustart');
    if (p.status === 'finished' && !this.finished) {
      this.finished = true;
      this.hud.finish(`${elapsed.toFixed(2)} s`, null);
      confetti(this, x + cw / 2, y - 40);
      finishSound();
    }
    const now = this.time.now;
    this.feed = this.feed.filter((l) => l.until > now);
    this.hud.feed(this.feed.map((l) => l.text));
  }

  private onEvents(events: RaceEvent[]): void {
    for (const e of events) {
      this.combat.onEvent(e);
      let text = '';
      if (e.type === 'hit') text = e.by === ME ? `Treffer gegen Dummy (${e.source === 'egg' ? 'Ei' : e.source === 'freeze' ? 'Frost-Ei' : 'Flügel'})` : '';
      else if (e.type === 'item' && e.id === ME) {
        text = `${this.setup.config.specialItems.find((s) => s.id === e.item)?.name} benutzt`;
        this.hud.used(this.slots().indexOf(e.item));
      } else if (e.type === 'death' && e.id === ME) text = 'Rührei! Zurück zum Checkpoint';
      else if (e.type === 'flap' && e.id === ME) this.me.flapAttack(e.range);
      if (text) this.feed.push({ text, until: this.time.now + 3000 });
    }
    this.feed = this.feed.slice(-5);
  }
}
