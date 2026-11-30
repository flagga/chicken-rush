import Phaser from 'phaser';
import { ART, iconKey, screenConfetti, uiKey } from './fx';
import { outlined, screenLayer, VIEW } from './view';
import { sfx } from '../audio';

export interface HudSlot {
  id: string;
  /** Item kind: picks the slot frame (attack / defense / utility). */
  kind: string;
  /** Key shown on the slot (1–5). */
  key: string;
  count: number;
}

/** A chicken on the progress bar: `ratio` 0 (start) … 1 (finish). */
export interface ProgressPin {
  ratio: number;
  color: number;
  me: boolean;
}

const SLOT = 56;
const GAP = 6;
/** One slot per special item (1–5). */
const MAX_SLOTS = 5;
const BAR = { y: 24, width: 600 };
const MAX_PINS = 40;

interface SlotView {
  box: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Image;
  key: Phaser.GameObjects.Text;
  count: Phaser.GameObjects.Text;
  cooldown: Phaser.GameObjects.Graphics;
}

/**
 * Game HUD shared by sandbox, training and race (design coordinates, see view.ts): time, place badge, progress bar,
 * item slots in their kind's frame, flap cooldown, banner, the 3-2-1-LOS countdown with key pictograms, the finish
 * ribbon and the commentary feed. Values are pushed in every frame and only redrawn when they change.
 */
export class Hud {
  /** Screen layer of the HUD (design coordinates); scenes may add their own screen effects below the HUD. */
  readonly layer: Phaser.GameObjects.Container;
  private readonly timeText: Phaser.GameObjects.Text;
  private readonly infoText: Phaser.GameObjects.Text;
  private readonly cornerText: Phaser.GameObjects.Text;
  private readonly feedText: Phaser.GameObjects.Text;
  private readonly bannerText: Phaser.GameObjects.Text;
  private readonly countdownImg: Phaser.GameObjects.Image | null;
  private readonly badge: Phaser.GameObjects.Container | null;
  private readonly badgeText: Phaser.GameObjects.Text | null;
  private readonly slots: SlotView[] = [];
  private readonly flapSlot: SlotView;
  private readonly bar: Phaser.GameObjects.Container | null;
  private readonly pins: Phaser.GameObjects.Image[] = [];
  private flags: Phaser.GameObjects.Image[] = [];
  private keyHints: Phaser.GameObjects.Container | null = null;
  private finishShown = false;
  private lastBanner = '';
  private lastCountdown: string | null = null;
  private lastPlace = 0;
  private pendingPlace = 0;
  private pendingSince = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly opts: { place?: boolean; items?: boolean; progress?: boolean } = {},
  ) {
    const layer = (this.layer = screenLayer(scene, 10));
    const has = (k: string) => scene.textures.exists(k);
    this.badge = null;
    this.badgeText = null;
    if (opts.place && has(uiKey('place_badge'))) {
      const img = scene.add.image(0, 0, uiKey('place_badge')).setScale(ART * 0.9);
      this.badgeText = scene.add.text(0, 2, '', outlined(22)).setOrigin(0.5);
      this.badge = scene.add.container(16 + img.displayWidth / 2, 10 + img.displayHeight / 2, [img, this.badgeText]);
      layer.add(this.badge);
    }
    const left = this.badge ? 16 + 66 : 16;
    this.timeText = scene.add.text(left, 8, '', outlined(26));
    this.infoText = scene.add.text(left, 42, '', outlined(13));
    this.cornerText = scene.add.text(16, VIEW.height - 10, '', outlined(11, { color: '#e0e0e0' })).setOrigin(0, 1);
    this.feedText = scene.add.text(VIEW.width - 14, 48, '', outlined(13, { align: 'right', lineSpacing: 4 })).setOrigin(1, 0);
    this.bannerText = scene.add.text(VIEW.width / 2, 128, '', outlined(34, { align: 'center' })).setOrigin(0.5).setVisible(false);
    this.countdownImg = has(uiKey('countdown_3')) ? scene.add.image(VIEW.width / 2, 190, uiKey('countdown_3')).setVisible(false) : null;
    layer.add([this.timeText, this.infoText, this.cornerText, this.feedText, this.bannerText]);
    if (this.countdownImg) layer.add(this.countdownImg);

    // Progress bar at the top centre: start → finish, checkpoint flags, a pin per chicken.
    this.bar = opts.progress && has(uiKey('progress_bar')) ? scene.add.container(VIEW.width / 2, BAR.y, [scene.add.image(0, 0, uiKey('progress_bar')).setScale(ART)]) : null;
    if (this.bar) layer.add(this.bar);

    this.flapSlot = this.makeSlot('flap', 'F');
    if (has(iconKey('power_flap'))) {
      this.flapSlot.icon.setTexture(iconKey('power_flap')).setVisible(true);
      this.fitIcon(this.flapSlot);
    }
    if (opts.items) for (let i = 0; i < MAX_SLOTS; i++) this.slots.push(this.makeSlot('utility', String(i + 1)));
    else this.flapSlot.box.setVisible(false);
  }

  private makeSlot(kind: string, key: string): SlotView {
    const s = this.scene;
    const frameKey = uiKey(`slot_${kind}`);
    const frame = s.textures.exists(frameKey) ? s.add.image(0, 0, frameKey).setScale(ART) : s.add.rectangle(0, 0, SLOT, SLOT, 0x3b2352, 0.85);
    const img = s.add.image(0, 0, '__DEFAULT').setVisible(false);
    const keyText = s.add.text(-SLOT / 2 + 2, -SLOT / 2 - 2, key, outlined(13, { color: '#ffe082' }));
    const count = s.add.text(SLOT / 2 - 2, SLOT / 2 + 1, '', outlined(12)).setOrigin(1, 1);
    const cooldown = s.add.graphics();
    const box = s.add.container(0, VIEW.height - 38, [frame, img, cooldown, keyText, count]);
    this.layer.add(box);
    return { box, frame, icon: img, key: keyText, count, cooldown };
  }

  private fitIcon(v: SlotView): void {
    const size = Math.max(v.icon.width, v.icon.height) || 1;
    v.icon.setScale((SLOT - 22) / size);
  }

  time(seconds: number): void {
    const text = `${seconds.toFixed(seconds < 100 ? 2 : 1)} s`;
    if (this.timeText.text !== text) this.timeText.setText(text);
  }

  info(text: string): void {
    if (this.infoText.text !== text) this.infoText.setText(text);
  }

  corner(text: string): void {
    if (this.cornerText.text !== text) this.cornerText.setText(text);
  }

  /** Place in the race; the badge pops when it changes. */
  place(place: number): void {
    if (!this.badge || !this.badgeText) return;
    // A new place only counts once it held for half a second (two chickens side by side swap ranks back and forth).
    const now = this.scene.time.now;
    if (place !== this.pendingPlace) {
      this.pendingPlace = place;
      this.pendingSince = now;
    }
    if (now - this.pendingSince < 500 && this.lastPlace) return;
    const text = place > 0 ? String(place) : '–';
    if (this.badgeText.text !== text) {
      this.badgeText.setText(text);
      if (this.lastPlace && place && place !== this.lastPlace) {
        sfx(place < this.lastPlace ? 'place_up' : 'place_down', { volume: 0.5 });
        this.scene.tweens.add({ targets: this.badge, scale: { from: 1.3, to: 1 }, duration: 220, ease: 'Back.Out' });
        this.badgeText.setColor(place < this.lastPlace ? '#a5d6a7' : '#ff8a80');
        this.scene.time.delayedCall(600, () => this.badgeText?.setColor('#ffffff'));
      }
      this.lastPlace = place;
    }
  }

  /** Progress bar: checkpoint flags (ratios, set once) and a pin per chicken; the own pin is big and yellow. */
  progress(pins: ProgressPin[], checkpoints: number[]): void {
    const bar = this.bar;
    if (!bar) return;
    const s = this.scene;
    const half = (BAR.width - 40) / 2;
    if (this.flags.length !== checkpoints.length && s.textures.exists(uiKey('progress_flag'))) {
      this.flags.forEach((f) => f.destroy());
      this.flags = checkpoints.map((r) => s.add.image(-half + r * half * 2, 0, uiKey('progress_flag')).setScale(ART).setOrigin(0.2, 1));
      bar.add(this.flags);
    }
    if (!s.textures.exists(uiKey('progress_pin'))) return;
    // Others first, the own pin last so it is drawn on top.
    const ordered = [...pins.filter((p) => !p.me), ...pins.filter((p) => p.me)].slice(-MAX_PINS);
    while (this.pins.length < ordered.length) {
      const pin = s.add.image(0, 0, uiKey('progress_pin')).setOrigin(0.5, 0.85);
      this.pins.push(pin);
      bar.add(pin);
    }
    this.pins.forEach((pin, i) => {
      const p = ordered[i];
      pin.setVisible(!!p);
      if (!p) return;
      pin.setPosition(-half + Phaser.Math.Clamp(p.ratio, 0, 1) * half * 2, 2).setTint(p.me ? 0xffd54f : p.color).setScale(ART * (p.me ? 1.35 : 0.9));
    });
  }

  /** Item slots in their kind's frame (icon, key, count; empty ones faded) and the flap cooldown; centred at the bottom. */
  items(slots: HudSlot[], flap: { cooldown: number; max: number } | null): void {
    const shown = this.slots.slice(0, slots.length);
    const count = shown.length + (flap ? 1 : 0);
    let x = VIEW.width / 2 - ((count - 1) * (SLOT + GAP)) / 2;
    if (flap) {
      this.flapSlot.box.setVisible(true).setX(x);
      this.drawCooldown(this.flapSlot, flap.max > 0 ? flap.cooldown / flap.max : 0);
      this.flapSlot.icon.setAlpha(flap.cooldown > 0 ? 0.45 : 1);
      x += SLOT + GAP;
    } else this.flapSlot.box.setVisible(false);
    this.slots.forEach((v, i) => {
      const slot = slots[i];
      v.box.setVisible(!!slot);
      if (!slot) return;
      v.box.setX(x + i * (SLOT + GAP));
      const frameKey = uiKey(`slot_${slot.kind}`);
      if (v.frame instanceof Phaser.GameObjects.Image && v.frame.texture.key !== frameKey && this.scene.textures.exists(frameKey)) v.frame.setTexture(frameKey);
      const tex = iconKey(slot.id);
      if (this.scene.textures.exists(tex) && v.icon.texture.key !== tex) {
        v.icon.setTexture(tex).setVisible(true);
        this.fitIcon(v);
      }
      v.key.setText(slot.key);
      v.count.setText(slot.count > 0 ? `×${slot.count}` : '');
      v.box.setAlpha(slot.count > 0 ? 1 : 0.35);
    });
  }

  /** Pop on the slot of an item that was just used. */
  used(index: number): void {
    const v = this.slots[index];
    if (v) this.scene.tweens.add({ targets: v.box, scale: { from: 1.25, to: 1 }, duration: 180, ease: 'Back.Out' });
  }

  private drawCooldown(v: SlotView, f: number): void {
    const g = v.cooldown.clear();
    if (f <= 0) return;
    g.fillStyle(0x000000, 0.5).slice(0, 0, SLOT / 2 - 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f, false).fillPath();
  }

  /** Big centred message; pops in when it changes, '' hides it. */
  banner(text: string): void {
    if (text === this.lastBanner) return;
    this.lastBanner = text;
    this.bannerText.setText(text).setVisible(text !== '');
    if (text) this.scene.tweens.add({ targets: this.bannerText, scale: { from: 0.6, to: 1 }, duration: 260, ease: 'Back.Out' });
  }

  /** 3-2-1-LOS with the delivered countdown art: each step pops in; LOS flashes the screen. */
  countdown(step: 3 | 2 | 1 | 'go' | null): void {
    const k = step === null ? null : String(step);
    if (k === this.lastCountdown) return;
    this.lastCountdown = k;
    if (!this.countdownImg) return this.banner(step === null ? '' : step === 'go' ? 'LOS!' : String(step));
    if (k === null) {
      this.scene.tweens.add({ targets: this.countdownImg, alpha: 0, scale: ART * 0.8, duration: 200, onComplete: () => this.countdownImg?.setVisible(false) });
      return;
    }
    sfx(step === 'go' ? 'countdown_go' : 'countdown_tick', { volume: 0.8 });
    this.countdownImg.setTexture(uiKey(`countdown_${k}`)).setVisible(true).setAlpha(1);
    this.scene.tweens.add({ targets: this.countdownImg, scale: { from: ART * 2.2, to: ART }, duration: 260, ease: 'Back.Out' });
    if (step === 'go') this.scene.cameras.main.flash(160, 255, 255, 255);
  }

  /**
   * Controls as pictograms (no sentences): key caps [A][D], the space bar with an up arrow, [F] with the flap icon and
   * [1]–[5] with the item icons. `items` lists the item ids for 1–5 (empty for the sandbox).
   */
  showKeys(on: boolean, items: string[] = []): void {
    if (!on) {
      if (this.keyHints) {
        const k = this.keyHints;
        this.keyHints = null;
        this.scene.tweens.add({ targets: k, alpha: 0, duration: 250, onComplete: () => k.destroy() });
      }
      return;
    }
    if (this.keyHints || !this.scene.textures.exists(uiKey('key_cap'))) return;
    const s = this.scene;
    const parts: Phaser.GameObjects.GameObject[] = [];
    const CAP = 28;
    let x = 0;
    const cap = (label: string, under?: string | Phaser.GameObjects.GameObject) => {
      parts.push(s.add.image(x + CAP / 2, 0, uiKey('key_cap')).setDisplaySize(CAP, CAP));
      parts.push(s.add.text(x + CAP / 2, -1, label, outlined(14, { color: '#3b2352', strokeThickness: 0 })).setOrigin(0.5));
      if (typeof under === 'string') parts.push(s.add.text(x + CAP / 2, 28, under, outlined(16)).setOrigin(0.5));
      else if (under) parts.push(under);
      x += CAP + 4;
    };
    const icon = (key: string) => {
      const i = s.add.image(x + CAP / 2, 29, key);
      return i.setScale(22 / Math.max(i.width, i.height));
    };
    cap('A', '←');
    cap('D', '→');
    x += 14;
    if (s.textures.exists(uiKey('key_wide'))) {
      const w = CAP * 2.6;
      parts.push(s.add.image(x + w / 2, 0, uiKey('key_wide')).setDisplaySize(w, CAP), s.add.text(x + w / 2, 28, '↑', outlined(16)).setOrigin(0.5));
      x += w + 4;
    }
    if (this.opts.items) {
      x += 14;
      cap('F', s.textures.exists(iconKey('power_flap')) ? icon(iconKey('power_flap')) : undefined);
      x += 10;
      items.forEach((id, n) => cap(String(n + 1), s.textures.exists(iconKey(id)) ? icon(iconKey(id)) : undefined));
    }
    const width = x - 4;
    const pad = 12;
    const back = s.add.graphics().fillStyle(0x3b2352, 0.55).fillRoundedRect(-pad, -CAP / 2 - pad, width + pad * 2, CAP + 42 + pad, 12);
    const box = s.add.container(VIEW.width / 2 - width / 2, 300, [back, ...parts]).setAlpha(0);
    this.layer.add(box);
    this.keyHints = box;
    s.tweens.add({ targets: box, alpha: 1, duration: 300 });
  }

  /** Finish: a ribbon with the place (or the time) pops up in the middle, confetti falls over the whole screen. */
  finish(text: string, place: number | null): void {
    if (this.finishShown) return;
    this.finishShown = true;
    const s = this.scene;
    this.banner('');
    const parts: Phaser.GameObjects.GameObject[] = [];
    if (s.textures.exists(uiKey('finish_ribbon'))) parts.push(s.add.image(0, 30, uiKey('finish_ribbon')).setScale(ART));
    parts.push(s.add.text(0, 24, text, outlined(26)).setOrigin(0.5));
    if (place !== null && s.textures.exists(uiKey('place_badge'))) {
      parts.push(s.add.image(0, -46, uiKey('place_badge')).setScale(ART * 1.7), s.add.text(0, -43, String(place), outlined(40)).setOrigin(0.5));
    }
    const box = s.add.container(VIEW.width / 2, 170, parts).setScale(0.3);
    this.layer.add(box);
    s.tweens.add({ targets: box, scale: 1, duration: 420, ease: 'Back.Out' });
    screenConfetti(s, this.layer, VIEW.width);
  }

  /** Clears the finish ribbon (sandbox / training restart). */
  resetFinish(): void {
    if (!this.finishShown) return;
    this.finishShown = false;
    this.layer.list.filter((o) => o instanceof Phaser.GameObjects.Container && o !== this.badge && o !== this.bar && o !== this.keyHints && !this.isSlot(o)).forEach((o) => o.destroy());
  }

  private isSlot(o: Phaser.GameObjects.GameObject): boolean {
    return o === this.flapSlot.box || this.slots.some((v) => v.box === o);
  }

  feed(lines: string[]): void {
    const text = lines.join('\n');
    if (this.feedText.text !== text) this.feedText.setText(text);
  }
}
