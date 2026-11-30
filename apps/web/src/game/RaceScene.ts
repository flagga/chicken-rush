import Phaser from 'phaser';
import { preloadChickenAtlas } from './rig/ChickenRig';
import { PLAYER_FLAGS } from '@chicken-rush/protocol';
import type { RaceEvent } from '@chicken-rush/game-core';
import { DEFAULT_APPEARANCE, type Appearance } from './appearance';
import { KeyboardInput } from './keyboard';
import type { RaceConnection } from './net/RaceConnection';
import { ChickenView, chickenColor, rigAppearance, type ChickenLook } from './render';
import { LevelView, preloadLevelArt } from './level/LevelView';
import { preloadWelcomeSigns } from './level/WelcomeSigns';
import { CombatView } from './CombatView';
import { confetti, preloadFx, stars } from './fx';
import { Hud, type ProgressPin } from './Hud';
import { finishSound, preloadSfx } from '../audio';
import { CameraLook, setupCamera } from './view';
import { feedText } from './feed';

const has = (flags: number, f: number) => (flags & f) !== 0;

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
  private celebrated = false;
  private feedLines: Array<{ text: string; until: number }> = [];
  private readonly camLook = new CameraLook();
  private pins: ProgressPin[] = [];
  /** Banner for everyone when the Golden Chicken is crowned. */
  private crownBanner: { text: string; until: number } | null = null;

  constructor() {
    super('race');
  }

  preload(): void {
    preloadChickenAtlas(this);
    preloadLevelArt(this);
    preloadWelcomeSigns(this, this.conn.ctx.level.level);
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
    this.combat = new CombatView(this, this.conn.ctx.config, (id) => (id === this.conn.you ? (this.me ?? undefined) : this.others.get(id)));
    this.camTarget = this.add.zone(level.level.spawn.x, level.level.spawn.y, 1, 1);
    // No pixel rounding: rounding floors the camera every frame (zoom 2 → 2-px steps, stalled lerp) and makes the
    // chicken shiver against the background, worst on 120 Hz screens. The art is not pixel art.
    this.cameras.main.startFollow(this.camTarget, false, 0.15, 0.12);

    preloadSfx();
    this.hud = new Hud(this, { place: !this.conn.spectator, items: !this.conn.spectator, progress: true });
    this.keyboard = new KeyboardInput(this);
  }

  /** Position along the track for the progress bar: 0 at the start line, 1 at the finish. */
  private ratio(x: number): number {
    const { spawn, finish } = this.conn.ctx.level.level;
    return (x - spawn.x) / (finish.x - spawn.x || 1);
  }

  /** Every special item has a fixed key (1–5, catalogue order), also when the player owns none of it. */
  private get itemSlots(): string[] {
    return this.conn.ctx.config.specialItems.map((s) => s.id);
  }

  override update(_time: number, deltaMs: number): void {
    const dtMs = 1000 / this.conn.ctx.config.physics.tickRate;
    this.accumulator += Math.min(deltaMs, 250);
    while (this.accumulator >= dtMs) {
      this.accumulator -= dtMs;
      const slots = this.itemSlots;
      this.conn.tick(this.keyboard.sample((i) => (slots[i] && (this.conn.inventory[slots[i]] ?? 0) > 0 ? slots[i] : null)));
    }
    this.renderFrame(deltaMs / 1000, this.accumulator / dtMs);
  }

  /** The Golden Chicken: first over the line on a level that ends in the Golden Nest. */
  private isGolden(id: string): boolean {
    return this.levelView.goldenNest !== null && this.conn.rankOrder[0] === id;
  }

  private kindOf(itemId: string): string {
    return this.conn.ctx.config.specialItems.find((s) => s.id === itemId)?.category ?? 'utility';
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

  /** `alpha` 0…1: how far this frame is between the last simulated tick and the next one. */
  private renderFrame(dt: number, alpha: number): void {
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
      // Drawn between the previous and the current tick (not across a respawn teleport), plus the decaying correction.
      const prev = conn.prevPos && Math.abs(conn.prevPos.x - p.x) < 100 && Math.abs(conn.prevPos.y - p.y) < 100 ? conn.prevPos : { x: p.x, y: p.y };
      const feetX = Phaser.Math.Linear(prev.x, p.x, alpha) + conn.renderOffset.x + cw / 2;
      const feetY = Phaser.Math.Linear(prev.y, p.y, alpha) + conn.renderOffset.y + ch;
      this.me.update(
        { feetX, feetY, vx: p.vx, vy: p.vy, facing: p.facing, grounded: p.grounded, gliding: p.gliding, dead: p.status === 'dead', celebrating: p.status === 'finished', golden: p.status === 'finished' && this.isGolden(conn.you!), shield: (c?.shield ?? 0) > 0, protected: (c?.protection ?? 0) > 0, knockback: (c?.knockback ?? 0) > 0, nitro: (c?.nitro ?? 0) > 0, slowed: (c?.slowed ?? 0) > 0 },
        dt,
      );
      this.levelView.setCheckpoints(p.checkpoint);
      if (p.status === 'finished' && !this.celebrated) {
        this.celebrated = true;
        confetti(this, feetX, feetY - 60);
        finishSound();
      }
      if (p.status !== 'finished') {
        const o = this.camLook.update(p, conn.ctx.stats.speed, dt);
        followX = feetX + o.x;
        followY = feetY + o.y;
        this.camLook.respawn(this.cameras.main, p.status === 'dead', { x: followX, y: followY });
      }
    }

    const remotes = conn.remotePoses();
    const seen = new Set<string>();
    const pins: ProgressPin[] = p && this.me ? [{ ratio: this.ratio(p.x + cw / 2), color: 0xffd54f, me: true }] : [];
    for (const r of remotes) {
      seen.add(r.id);
      if (!has(r.flags, PLAYER_FLAGS.disconnected)) pins.push({ ratio: this.ratio(r.x + cw / 2), color: rigAppearance(conn.appearanceOf(r.id) ? this.look(r.id) : undefined, chickenColor(r.id)).color ?? 0xfafafa, me: false });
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
          gliding: has(r.flags, PLAYER_FLAGS.gliding),
          dead: has(r.flags, PLAYER_FLAGS.dead),
          faded: has(r.flags, PLAYER_FLAGS.disconnected),
          slowed: has(r.flags, PLAYER_FLAGS.slowed),
          nitro: has(r.flags, PLAYER_FLAGS.nitro),
          celebrating: has(r.flags, PLAYER_FLAGS.finished),
          golden: has(r.flags, PLAYER_FLAGS.finished) && this.isGolden(r.id),
          protected: has(r.flags, PLAYER_FLAGS.protected),
          shield: has(r.flags, PLAYER_FLAGS.shield),
          knockback: has(r.flags, PLAYER_FLAGS.knockback),
        },
        dt,
      );
    }
    this.pins = pins;
    // "This is you" arrow as soon as other chickens are around.
    this.me?.showArrow(this.others.size > 0);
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

    this.combat.sync(conn.projectiles());

    // Moving platforms, saws and belts at the same in-between time as the own chicken (spectators: the server clock,
    // already fractional), so on 120 Hz screens they do not step every other frame.
    const levelTick = this.conn.spectator ? this.nowTick() : this.nowTick() - 1 + alpha;
    this.levelView.update(levelTick / this.rate, { music: !this.inIntro() });
    this.drawHud();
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
      hud.place(place);
      hud.info(total > 1 ? `von ${total}` : '');
      hud.items(
        this.itemSlots.map((id, i) => ({ id, kind: this.kindOf(id), key: String(i + 1), count: conn.inventory[id] ?? 0 })),
        { cooldown: c?.flapCooldown ?? 0, max: conn.ctx.config.combat.flap.cooldown / conn.ctx.stats.wingPower },
      );
    }
    const lvl = conn.ctx.level.level;
    hud.progress(this.pins, lvl.checkpoints.map((cp) => this.ratio(cp.spawn.x)));
    hud.corner(`Ping ${conn.pingMs} ms`);

    // Countdown with the delivered art, then banners for the other phases.
    let step: 3 | 2 | 1 | 'go' | null = null;
    let banner = '';
    if (conn.phase === 'lobby') banner = 'Warten auf alle Hühner …';
    else if (this.inIntro()) banner = 'Gleich geht’s los!';
    else if (start !== null && now < start) step = Math.min(3, Math.ceil((start - now) / this.rate)) as 3 | 2 | 1;
    else if (start !== null && now < start + this.rate * 0.8) step = 'go';
    else if (p?.status === 'finished') hud.finish(`${elapsed.toFixed(2)} s`, conn.rankOrder.indexOf(conn.you!) + 1 || null);
    else if (conn.phase === 'finished') banner = conn.results?.aborted ? 'Rennen abgebrochen' : 'Rennen beendet';
    if (!banner && this.crownBanner && this.time.now < this.crownBanner.until && p?.status !== 'finished') banner = this.crownBanner.text;
    hud.countdown(step);
    // Controls as pictograms while waiting for the start (intro, countdown), gone once the race runs.
    hud.showKeys(!conn.spectator && (conn.phase === 'lobby' || this.inIntro() || (start !== null && now < start)), this.itemSlots);
    hud.banner(banner);

    const t = this.time.now;
    this.feedLines = this.feedLines.filter((l) => l.until > t);
    hud.feed(this.feedLines.map((l) => l.text));
  }

  private onRaceEvents(events: RaceEvent[]): void {
    for (const e of events) {
      this.combat.onEvent(e);
      let text = feedText(e, this.conn.you, (id) => this.conn.labelOf(id));
      if (e.type === 'finish' && e.rank === 1 && this.levelView.goldenNest) {
        const who = e.id === this.conn.you ? 'Du bist' : `${this.conn.labelOf(e.id)} ist`;
        text = `👑 ${who} das Goldene Huhn!`;
        this.crownBanner = { text, until: this.time.now + 3500 };
        this.levelView.crown();
        this.cameras.main.flash(250, 255, 220, 120);
      }
      if (e.type === 'finish') {
        const view = this.others.get(e.id);
        if (view) stars(this, view.feet.x, view.feet.y - 40, 4);
      } else if (e.type === 'item' && e.id === this.conn.you) this.hud.used(this.itemSlots.indexOf(e.item));
      else if (e.type === 'flap') (e.id === this.conn.you ? this.me : this.others.get(e.id))?.flapAttack(e.range);
      if (text) this.feedLines.push({ text, until: this.time.now + 5000 });
    }
    this.feedLines = this.feedLines.slice(-6);
  }
}
