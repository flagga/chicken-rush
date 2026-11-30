import Phaser from 'phaser';
import { preloadChickenAtlas } from './rig/ChickenRig';
import { PLAYER_FLAGS } from '@chicken-rush/protocol';
import type { RaceEvent } from '@chicken-rush/game-core';
import { DEFAULT_APPEARANCE, type Appearance } from './appearance';
import { KeyboardInput } from './keyboard';
import type { RaceConnection } from './net/RaceConnection';
import { ChickenView, chickenColor, type ChickenLook } from './render';
import { LevelView, preloadLevelArt } from './level/LevelView';
import { CombatView } from './CombatView';
import { confetti, preloadFx, stars } from './fx';
import { Hud } from './Hud';
import { finishSound, preloadSfx } from '../audio';
import { setupCamera, VIEW } from './view';

const has = (flags: number, f: number) => (flags & f) !== 0;
const BLOCKED_BY: Record<string, string> = { bubble: 'Schutzblase', shield: 'Schild', helmet: 'Eierschalenhelm', protection: 'Schutzphase' };
const HIT_TEXT: Record<string, (by: string, target: string) => string> = {
  egg: (b, t) => `🥚 ${b} trifft ${t} mit einem Ei!`,
  flap: (b, t) => `🐔 ${b} haut ${t} um!`,
  power_flap: (b, t) => `👊 ${b} verpasst ${t} die Hühnerfaust!`,
  bomb: (b, t) => `💥 ${b}s Gackerbombe erwischt ${t}!`,
  banana: (_b, t) => `🍌 ${t} rutscht auf einer Banane aus!`,
  freeze: (b, t) => `🧊 ${b} friert ${t} ein!`,
  feathers: (b, t) => `🪶 ${b} lässt Federn auf ${t} regnen!`,
  rope: (b, t) => `🪢 ${b} zieht ${t} am Gummiseil zurück!`,
};
const SLOTS_PER_PAGE = 9;

/** Multiplayer race view: predicted own chicken, interpolated opponents, intro fly-over, HUD, commentary, spectating. */
export class RaceScene extends Phaser.Scene {
  private conn!: RaceConnection;
  private keyboard!: KeyboardInput;
  private accumulator = 0;
  private me: ChickenView | null = null;
  private others = new Map<string, ChickenView>();
  private combat!: CombatView;
  private camTarget!: Phaser.GameObjects.Zone;
  private levelView!: LevelView;
  private hud!: Hud;
  private feathers!: Phaser.GameObjects.Graphics;
  private celebrated = false;
  private feedLines: Array<{ text: string; until: number }> = [];
  private lookAhead = 0;
  private slots: string[] | null = null;
  private page = 0;

  constructor() {
    super('race');
  }

  preload(): void {
    preloadChickenAtlas(this);
    preloadLevelArt(this);
    preloadFx(this, this.conn.ctx.config.specialItems.map((s) => s.id));
  }

  init(data: { conn: RaceConnection }): void {
    this.conn = data.conn;
    this.conn.events.raceEvents = (events: RaceEvent[]) => this.onRaceEvents(events);
  }

  private look(id: string): ChickenLook {
    const a = this.conn.appearanceOf(id);
    const appearance: Appearance = a ? { color: a.color, hair: a.hair, equipment: a.equipment } : { ...DEFAULT_APPEARANCE };
    return { config: this.conn.ctx.config, appearance };
  }

  create(): void {
    const level = this.conn.ctx.level;
    setupCamera(this, level.level.bounds).setBackgroundColor('#bfe6ff');
    this.levelView = new LevelView(this, level);
    const you = this.conn.you;
    if (you) {
      const dev = !this.conn.appearanceOf(you);
      this.me = new ChickenView(this, chickenColor(you), this.conn.ctx.stats.speed, 'Du', dev ? undefined : this.look(you), { local: true });
    }
    this.combat = new CombatView(this, (id) => (id === this.conn.you ? (this.me ?? undefined) : this.others.get(id)));
    this.camTarget = this.add.zone(level.level.spawn.x, level.level.spawn.y, 1, 1);
    this.cameras.main.startFollow(this.camTarget, true, 0.15, 0.12);

    this.feathers = this.add.graphics();
    preloadSfx();
    this.hud = new Hud(this, { place: !this.conn.spectator, items: !this.conn.spectator });
    // Feather storm sits in the HUD layer (screen coordinates), below the HUD texts.
    this.hud.layer.addAt(this.feathers, 0);
    this.keyboard = new KeyboardInput(this);
    this.keyboard.onKey('TAB', () => {
      const pages = Math.max(1, Math.ceil(this.itemSlots().length / SLOTS_PER_PAGE));
      this.page = (this.page + 1) % pages;
    });
  }

  /** Items in catalogue order, fixed for the whole race so numbers never shift; Tab flips pages of nine. */
  itemSlots(): string[] {
    if (!this.slots && this.conn.combat) {
      this.slots = this.conn.ctx.config.specialItems.map((s) => s.id).filter((id) => (this.conn.inventory[id] ?? 0) > 0);
    }
    return this.slots ?? [];
  }

  private pageSlots(): string[] {
    return this.itemSlots().slice(this.page * SLOTS_PER_PAGE, (this.page + 1) * SLOTS_PER_PAGE);
  }

  override update(_time: number, deltaMs: number): void {
    const dtMs = 1000 / this.conn.ctx.config.physics.tickRate;
    this.accumulator += Math.min(deltaMs, 250);
    while (this.accumulator >= dtMs) {
      this.accumulator -= dtMs;
      const slots = this.pageSlots();
      this.conn.tick(this.keyboard.sample((i) => (slots[i] && (this.conn.inventory[slots[i]] ?? 0) > 0 ? slots[i] : null)));
    }
    this.renderFrame(deltaMs / 1000);
  }

  private get rate(): number {
    return this.conn.ctx.config.physics.tickRate;
  }

  /** Server tick while not predicting (spectators), otherwise the predicted tick. */
  private nowTick(): number {
    return this.conn.spectator ? this.conn.serverTickNow() : this.conn.predictedTick;
  }

  private inIntro(): boolean {
    const start = this.conn.startTick;
    if (start === null || this.conn.introSeconds <= 0) return false;
    const countdownTicks = this.conn.ctx.config.race.countdownSeconds * this.rate;
    return this.nowTick() < start - countdownTicks;
  }

  private renderFrame(dt: number): void {
    const conn = this.conn;
    const { width: cw, height: ch } = conn.ctx.config.physics.collider;
    const p = conn.predicted;
    let followX: number | null = null;
    let followY: number | null = null;

    if (p && this.me) {
      const decay = Math.pow(0.001, dt);
      conn.renderOffset.x *= decay;
      conn.renderOffset.y *= decay;
      const c = conn.combat;
      const feetX = p.x + conn.renderOffset.x + cw / 2;
      const feetY = p.y + conn.renderOffset.y + ch;
      this.me.update(
        { feetX, feetY, vx: p.vx, vy: p.vy, facing: p.facing, grounded: p.grounded, sprinting: p.sprinting, gliding: p.gliding, dead: p.status === 'dead', celebrating: p.status === 'finished', bubble: (c?.bubble ?? 0) > 0, shield: (c?.shield ?? 0) > 0, knockback: (c?.knockback ?? 0) > 0, nitro: (c?.nitro ?? 0) > 0, slowed: (c?.slowed ?? 0) > 0, parachute: (c?.parachute ?? 0) > 0, exhausted: p.exhausted },
        dt,
      );
      this.levelView.setCheckpoints(p.checkpoint);
      if (p.status === 'finished' && !this.celebrated) {
        this.celebrated = true;
        confetti(this, feetX, feetY - 60);
        finishSound();
      }
      if (p.status !== 'finished') {
        const ratio = Math.min(1.6, Math.abs(p.vx) / conn.ctx.stats.speed);
        this.lookAhead = Phaser.Math.Linear(this.lookAhead, p.facing * 140 * Math.min(1, ratio + 0.3), Math.min(1, dt * 2.5));
        followX = feetX + this.lookAhead;
        followY = feetY - 40;
      }
    }

    const remotes = conn.remotePoses();
    const seen = new Set<string>();
    for (const r of remotes) {
      seen.add(r.id);
      let view = this.others.get(r.id);
      if (!view) {
        const look = conn.appearanceOf(r.id) ? this.look(r.id) : undefined;
        view = new ChickenView(this, chickenColor(r.id), conn.ctx.config.attributes.list[0]!.base, conn.labelOf(r.id), look);
        this.others.set(r.id, view);
      }
      view.update(
        {
          feetX: r.x + cw / 2,
          feetY: r.y + ch,
          vx: r.vx,
          vy: r.vy,
          facing: has(r.flags, PLAYER_FLAGS.facingLeft) ? -1 : 1,
          grounded: has(r.flags, PLAYER_FLAGS.grounded),
          sprinting: has(r.flags, PLAYER_FLAGS.sprinting),
          gliding: has(r.flags, PLAYER_FLAGS.gliding) || has(r.flags, PLAYER_FLAGS.parachute),
          dead: has(r.flags, PLAYER_FLAGS.dead),
          faded: has(r.flags, PLAYER_FLAGS.disconnected),
          slowed: has(r.flags, PLAYER_FLAGS.slowed),
          nitro: has(r.flags, PLAYER_FLAGS.nitro),
          parachute: has(r.flags, PLAYER_FLAGS.parachute),
          celebrating: has(r.flags, PLAYER_FLAGS.finished),
          bubble: has(r.flags, PLAYER_FLAGS.bubble),
          shield: has(r.flags, PLAYER_FLAGS.shield),
          knockback: has(r.flags, PLAYER_FLAGS.knockback),
        },
        dt,
      );
    }
    for (const [id, view] of this.others) {
      if (!seen.has(id)) {
        view.destroy();
        this.others.delete(id);
      }
    }

    // Spectating (not in the race, or already finished): follow the leading chicken still running.
    if (followX === null) {
      const leader =
        conn.rankOrder.map((id) => remotes.find((r) => r.id === id)).find((r) => r && !has(r.flags, PLAYER_FLAGS.finished) && !has(r.flags, PLAYER_FLAGS.disconnected)) ?? remotes[0];
      if (leader) {
        followX = leader.x + cw / 2;
        followY = leader.y;
      }
    }
    // Intro: the camera flies from the finish back to the start line.
    if (this.inIntro()) {
      const introStart = conn.startTick! - (conn.introSeconds + conn.ctx.config.race.countdownSeconds) * this.rate;
      const f = Phaser.Math.Clamp((this.nowTick() - introStart) / (conn.introSeconds * this.rate), 0, 1);
      const eased = Phaser.Math.Easing.Sine.InOut(f);
      const lvl = conn.ctx.level.level;
      followX = Phaser.Math.Linear(lvl.finish.x, lvl.spawn.x, eased);
      followY = Phaser.Math.Linear(lvl.finish.y, lvl.spawn.y - 40, eased);
      this.cameras.main.setLerp(1, 1);
    } else {
      this.cameras.main.setLerp(0.15, 0.12);
    }
    if (followX !== null && followY !== null) this.camTarget.setPosition(followX, followY);

    this.combat.sync(conn.projectiles(), conn.traps());

    this.levelView.update(this.nowTick() / this.rate);
    this.drawFeathers();
    this.drawHud();
  }

  /** Feather storm: feathers along the screen edges only; the own chicken stays visible. */
  private drawFeathers(): void {
    const g = this.feathers.clear();
    const v = this.conn.combat?.vision ?? 0;
    if (v <= 0) return;
    const { width, height } = VIEW;
    const t = this.time.now / 300;
    g.fillStyle(0xffffff, Math.min(0.85, v));
    for (let i = 0; i < 40; i++) {
      const edge = i % 4;
      const along = ((i * 97 + t * 40) % 1000) / 1000;
      const depth = 20 + ((i * 37) % 90);
      const x = edge === 0 ? depth : edge === 1 ? width - depth : along * width;
      const y = edge === 2 ? depth : edge === 3 ? height - depth : along * height;
      g.fillEllipse(x, y, 26, 10);
    }
  }

  private drawHud(): void {
    const conn = this.conn;
    const p = conn.predicted;
    const start = conn.startTick;
    const now = this.nowTick();
    const elapsed = start !== null && now > start ? ((p?.finishTick ?? now) - start) / this.rate : 0;
    const total = conn.rankOrder.length;
    const hud = this.hud;
    hud.time(elapsed);
    if (conn.spectator) {
      hud.info(`Zuschauermodus · ${total} Hühner`);
    } else {
      const c = conn.combat;
      const place = conn.rankOrder.indexOf(conn.you!) + 1;
      const all = this.itemSlots();
      hud.place(place, total);
      hud.info(`Platz ${place || '–'} von ${total} · Checkpoint ${p?.checkpoint ?? 0}/${conn.ctx.level.level.checkpoints.length}`);
      hud.stamina((p?.stamina ?? conn.ctx.stats.stamina) / conn.ctx.stats.stamina, p?.exhausted ?? false);
      hud.items(
        this.pageSlots().map((id, i) => ({ id, key: String(i + 1), count: conn.inventory[id] ?? 0 })),
        { page: this.page, pages: Math.max(1, Math.ceil(all.length / SLOTS_PER_PAGE)) },
        { cooldown: c?.flapCooldown ?? 0, max: conn.ctx.config.combat.flap.cooldown },
      );
      hud.chips([(c?.reservedAirJumps ?? 0) > 0 ? 'Extra-Sprung bereit' : '', (c?.slowed ?? 0) > 0 ? 'Eingefroren!' : ''].filter(Boolean).join('  ·  '));
    }
    hud.corner(`Ping ${conn.pingMs} ms`);

    // Countdown with the delivered art, then banners for the other phases.
    let step: 3 | 2 | 1 | 'go' | null = null;
    let banner = '';
    if (conn.phase === 'lobby') banner = 'Warten auf alle Hühner …';
    else if (this.inIntro()) banner = 'Gleich geht’s los!';
    else if (start !== null && now < start) step = Math.min(3, Math.ceil((start - now) / this.rate)) as 3 | 2 | 1;
    else if (start !== null && now < start + this.rate * 0.8) step = 'go';
    else if (p?.status === 'finished') banner = `Ziel! Platz ${conn.rankOrder.indexOf(conn.you!) + 1}`;
    else if (conn.phase === 'finished') banner = conn.results?.aborted ? 'Rennen abgebrochen' : 'Rennen beendet';
    hud.countdown(step);
    hud.banner(banner);

    const t = this.time.now;
    this.feedLines = this.feedLines.filter((l) => l.until > t);
    hud.feed(this.feedLines.map((l) => l.text));
  }

  private onRaceEvents(events: RaceEvent[]): void {
    const name = (id: string) => (id === this.conn.you ? 'Du' : this.conn.labelOf(id));
    for (const e of events) {
      this.combat.onEvent(e);
      let text = '';
      if (e.type === 'hit') text = (HIT_TEXT[e.source] ?? HIT_TEXT.flap!)(name(e.by), name(e.target));
      else if (e.type === 'blocked') text = `🛡 ${name(e.target)} blockt (${BLOCKED_BY[e.with]})`;
      else if (e.type === 'death') text = `🍳 ${name(e.id)} wurde zu Rührei!`;
      else if (e.type === 'finish') {
        text = `🏁 ${name(e.id)} ist im Ziel (${(e.ms / 1000).toFixed(2)} s)`;
        const view = this.others.get(e.id);
        if (view) stars(this, view.feet.x, view.feet.y - 40, 4);
      }
      else if (e.type === 'item' && e.item === 'nitro') text = `🚀 ${name(e.id)} zündet Nitro!`;
      if (e.type === 'item' && e.id === this.conn.you) this.hud.used(this.pageSlots().indexOf(e.item));
      else if (e.type === 'flap') (e.id === this.conn.you ? this.me : this.others.get(e.id))?.flapAttack();
      if (text) this.feedLines.push({ text, until: this.time.now + 5000 });
    }
    this.feedLines = this.feedLines.slice(-6);
  }
}
