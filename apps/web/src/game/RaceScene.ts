import Phaser from 'phaser';
import { PLAYER_FLAGS } from '@chicken-rush/protocol';
import type { RaceEvent } from '@chicken-rush/game-core';
import { ChickenView, chickenColor, drawCheckpoints, drawDynamic, drawStaticLevel } from './render';
import { KeyboardInput } from './keyboard';
import type { RaceConnection } from './net/RaceConnection';

const has = (flags: number, f: number) => (flags & f) !== 0;
const BLOCKED_BY: Record<string, string> = { bubble: 'Schutzblase', shield: 'Schild', helmet: 'Eierschalenhelm', protection: 'Schutzphase' };

/** Multiplayer race view: predicted own chicken, interpolated opponents, HUD and a commentary feed. */
export class RaceScene extends Phaser.Scene {
  private conn!: RaceConnection;
  private keyboard!: KeyboardInput;
  private accumulator = 0;
  private me!: ChickenView;
  private others = new Map<string, ChickenView>();
  private eggs = new Map<number, Phaser.GameObjects.Arc>();
  private dynamic!: Phaser.GameObjects.Graphics;
  private checkpointGfx!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Text;
  private staminaBar!: Phaser.GameObjects.Graphics;
  private banner!: Phaser.GameObjects.Text;
  private feed!: Phaser.GameObjects.Text;
  private feedLines: Array<{ text: string; until: number }> = [];
  private lookAhead = 0;
  private slots: string[] | null = null;

  constructor() {
    super('race');
  }

  init(data: { conn: RaceConnection }): void {
    this.conn = data.conn;
    this.conn.events.raceEvents = (events: RaceEvent[]) => this.onRaceEvents(events);
  }

  create(): void {
    const level = this.conn.ctx.level;
    this.cameras.main.setBounds(0, 0, level.level.bounds.width, level.level.bounds.height);
    this.cameras.main.setBackgroundColor('#bfe6ff');
    drawStaticLevel(this, level);
    this.checkpointGfx = this.add.graphics();
    this.dynamic = this.add.graphics();
    this.me = new ChickenView(this, chickenColor(this.conn.you), this.conn.ctx.stats.speed, 'Du');
    this.cameras.main.startFollow(this.me.container, true, 0.15, 0.12, 0, 40);

    const style = { fontFamily: 'monospace', fontSize: '14px', color: '#1b1b1b' };
    this.hud = this.add.text(12, 10, '', style).setScrollFactor(0).setDepth(10);
    this.staminaBar = this.add.graphics().setScrollFactor(0).setDepth(10);
    this.feed = this.add.text(this.scale.width - 12, 10, '', { ...style, align: 'right', fontSize: '13px' }).setOrigin(1, 0).setScrollFactor(0).setDepth(10);
    this.banner = this.add
      .text(this.scale.width / 2, 110, '', { fontFamily: 'sans-serif', fontSize: '40px', color: '#1b1b1b', backgroundColor: '#fff8e1', padding: { x: 18, y: 8 } })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(10)
      .setVisible(false);
    this.keyboard = new KeyboardInput(this);
  }

  /**
   * Items on keys 1–9 in catalogue order, fixed for the whole race so numbers never shift when an item runs out.
   * (Pages via Tab for more than nine kinds follow in M6.)
   */
  itemSlots(): string[] {
    if (!this.slots && this.conn.combat) {
      this.slots = this.conn.ctx.config.specialItems.map((s) => s.id).filter((id) => (this.conn.inventory[id] ?? 0) > 0);
    }
    return this.slots ?? [];
  }

  override update(_time: number, deltaMs: number): void {
    const dtMs = 1000 / this.conn.ctx.config.physics.tickRate;
    this.accumulator += Math.min(deltaMs, 250);
    while (this.accumulator >= dtMs) {
      this.accumulator -= dtMs;
      const slots = this.itemSlots();
      this.conn.tick(this.keyboard.sample((i) => (slots[i] && (this.conn.inventory[slots[i]] ?? 0) > 0 ? slots[i] : null)));
    }
    this.renderFrame(deltaMs / 1000);
  }

  private renderFrame(frameSeconds: number): void {
    const conn = this.conn;
    const { width: cw, height: ch } = conn.ctx.config.physics.collider;
    const p = conn.predicted;
    if (p) {
      const decay = Math.pow(0.001, frameSeconds);
      conn.renderOffset.x *= decay;
      conn.renderOffset.y *= decay;
      const c = conn.combat;
      this.me.update(
        {
          feetX: p.x + conn.renderOffset.x + cw / 2,
          feetY: p.y + conn.renderOffset.y + ch,
          vx: p.vx,
          vy: p.vy,
          facing: p.facing,
          grounded: p.grounded,
          sprinting: p.sprinting,
          gliding: p.gliding,
          dead: p.status === 'dead',
          bubble: (c?.bubble ?? 0) > 0,
          shield: (c?.shield ?? 0) > 0,
          knockback: (c?.knockback ?? 0) > 0,
        },
        frameSeconds,
      );
      const speedRatio = Math.min(1.6, Math.abs(p.vx) / conn.ctx.stats.speed);
      this.lookAhead = Phaser.Math.Linear(this.lookAhead, p.facing * 140 * Math.min(1, speedRatio + 0.3), Math.min(1, frameSeconds * 2.5));
      this.cameras.main.setFollowOffset(-this.lookAhead, 40);
      drawCheckpoints(this.checkpointGfx, conn.ctx.level, p.checkpoint);
    }

    const seen = new Set<string>();
    for (const r of conn.remotePoses()) {
      seen.add(r.id);
      let view = this.others.get(r.id);
      if (!view) {
        view = new ChickenView(this, chickenColor(r.id), conn.ctx.config.attributes.list[0]!.base, conn.nameOf(r.id));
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
          gliding: has(r.flags, PLAYER_FLAGS.gliding),
          dead: has(r.flags, PLAYER_FLAGS.dead),
          faded: has(r.flags, PLAYER_FLAGS.disconnected) || has(r.flags, PLAYER_FLAGS.finished),
          bubble: has(r.flags, PLAYER_FLAGS.bubble),
          shield: has(r.flags, PLAYER_FLAGS.shield),
          knockback: has(r.flags, PLAYER_FLAGS.knockback),
        },
        frameSeconds,
      );
    }
    for (const [id, view] of this.others) {
      if (!seen.has(id)) {
        view.destroy();
        this.others.delete(id);
      }
    }

    const liveEggs = new Set<number>();
    for (const e of conn.projectiles()) {
      liveEggs.add(e.id);
      const egg = this.eggs.get(e.id) ?? this.add.circle(e.x, e.y, 6, 0xfff8e1).setStrokeStyle(2, 0x8d6e63).setDepth(7);
      this.eggs.set(e.id, egg.setPosition(e.x, e.y));
    }
    for (const [id, egg] of this.eggs) {
      if (!liveEggs.has(id)) {
        egg.destroy();
        this.eggs.delete(id);
      }
    }

    drawDynamic(this.dynamic, conn.ctx.level, conn.predictedTick / conn.ctx.config.physics.tickRate);
    this.drawHud();
  }

  private drawHud(): void {
    const conn = this.conn;
    const p = conn.predicted;
    const rate = conn.ctx.config.physics.tickRate;
    const start = conn.startTick;
    const now = conn.predictedTick;
    const elapsed = start !== null && now > start ? ((p?.finishTick ?? now) - start) / rate : 0;
    const place = conn.rankOrder.indexOf(conn.you) + 1;
    const slots = this.itemSlots();
    const flapCd = conn.combat?.flapCooldown ?? 0;
    this.hud.setText(
      [
        `Platz ${place || '–'}/${conn.rankOrder.length}   Zeit ${elapsed.toFixed(1)} s   Ping ${conn.pingMs} ms`,
        `Checkpoint ${p?.checkpoint ?? 0}/${conn.ctx.level.level.checkpoints.length}   Flügel (F) ${flapCd > 0 ? flapCd.toFixed(1) + ' s' : 'bereit'}`,
        slots.length ? slots.map((id, i) => `${i + 1}:${conn.ctx.config.specialItems.find((s) => s.id === id)!.name}×${conn.inventory[id] ?? 0}`).join('  ') : 'Keine Items',
      ].join('\n'),
    );
    const max = conn.ctx.stats.stamina;
    this.staminaBar.clear().fillStyle(0x000000, 0.25).fillRect(12, 70, 200, 10).fillStyle(p?.exhausted ? 0xe53935 : 0x43a047).fillRect(12, 70, (200 * (p?.stamina ?? max)) / max, 10);

    let banner = '';
    if (conn.phase === 'lobby') banner = 'Warten auf den Start …';
    else if (start !== null && now < start) banner = String(Math.ceil((start - now) / rate));
    else if (start !== null && now < start + rate * 0.8) banner = 'LOS!';
    else if (p?.status === 'finished') banner = `Ziel! Platz ${place}`;
    else if (conn.phase === 'finished') banner = 'Rennen beendet';
    this.banner.setText(banner).setVisible(banner !== '');

    const t = this.time.now;
    this.feedLines = this.feedLines.filter((l) => l.until > t);
    this.feed.setText(this.feedLines.map((l) => l.text).join('\n'));
  }

  private onRaceEvents(events: RaceEvent[]): void {
    const name = (id: string) => (id === this.conn.you ? 'Du' : this.conn.nameOf(id));
    for (const e of events) {
      let text = '';
      if (e.type === 'hit') text = e.source === 'egg' ? `🥚 ${name(e.by)} trifft ${name(e.target)}!` : `🐔 ${name(e.by)} haut ${name(e.target)} um!`;
      else if (e.type === 'blocked') text = `🛡 ${name(e.target)} blockt (${BLOCKED_BY[e.with]})`;
      else if (e.type === 'death') text = `🍳 ${name(e.id)} wurde zu Rührei!`;
      else if (e.type === 'finish') text = `🏁 ${name(e.id)} ist im Ziel (${(e.ms / 1000).toFixed(2)} s)`;
      else if (e.type === 'flap') (e.id === this.conn.you ? this.me : this.others.get(e.id))?.flapAttack();
      if (text) this.feedLines.push({ text, until: this.time.now + 5000 });
    }
    this.feedLines = this.feedLines.slice(-6);
  }
}
