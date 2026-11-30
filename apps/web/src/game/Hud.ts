import Phaser from 'phaser';
import { ART, fxKey, iconKey, uiKey } from './fx';
import { outlined, screenLayer, VIEW } from './view';
import { sfx } from '../audio';

export interface HudSlot {
  id: string;
  /** Key shown on the slot (1–9). */
  key: string;
  count: number;
}

const SLOT = 44;
const GAP = 6;
const MAX_SLOTS = 9;

interface SlotView {
  box: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.NineSlice | Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Image;
  key: Phaser.GameObjects.Text;
  count: Phaser.GameObjects.Text;
  cooldown: Phaser.GameObjects.Graphics;
}

/**
 * Game HUD shared by sandbox, training and race (design coordinates, see view.ts): time, info line, stamina bar,
 * place badge, item slots with icons, flap cooldown, banner, the 3-2-1-LOS countdown and the commentary feed.
 * Everything is drawn from the delivered UI art; values are pushed in every frame and only redrawn when they change.
 */
export class Hud {
  /** Screen layer of the HUD (design coordinates); scenes may add their own screen effects below the HUD. */
  readonly layer: Phaser.GameObjects.Container;
  private readonly timeText: Phaser.GameObjects.Text;
  private readonly infoText: Phaser.GameObjects.Text;
  private readonly chipText: Phaser.GameObjects.Text;
  private readonly cornerText: Phaser.GameObjects.Text;
  private readonly feedText: Phaser.GameObjects.Text;
  private readonly bannerText: Phaser.GameObjects.Text;
  private readonly countdownImg: Phaser.GameObjects.Image | null;
  private readonly staminaFrame: Phaser.GameObjects.Image | null;
  private readonly staminaFill: Phaser.GameObjects.Image | null;
  private readonly staminaFallback: Phaser.GameObjects.Graphics;
  private readonly badge: Phaser.GameObjects.Container | null;
  private readonly badgeText: Phaser.GameObjects.Text | null;
  private readonly slots: SlotView[] = [];
  private readonly flapSlot: SlotView;
  private readonly pageText: Phaser.GameObjects.Text;
  private lastBanner = '';
  private lastCountdown: string | null = null;
  private lastPlace = 0;
  private readonly left: number;

  constructor(
    private readonly scene: Phaser.Scene,
    opts: { place?: boolean; items?: boolean } = {},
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
    this.left = this.badge ? 16 + 66 : 16;
    this.timeText = scene.add.text(this.left, 8, '', outlined(26));
    this.infoText = scene.add.text(this.left, 42, '', outlined(13));
    this.chipText = scene.add.text(16, 84, '', outlined(13, { color: '#ffe082' }));
    this.cornerText = scene.add.text(16, VIEW.height - 10, '', outlined(11, { color: '#e0e0e0' })).setOrigin(0, 1);
    this.feedText = scene.add.text(VIEW.width - 14, 12, '', outlined(13, { align: 'right', lineSpacing: 4 })).setOrigin(1, 0);
    this.bannerText = scene.add.text(VIEW.width / 2, 128, '', outlined(34, { align: 'center' })).setOrigin(0.5).setVisible(false);
    this.countdownImg = has(uiKey('countdown_3')) ? scene.add.image(VIEW.width / 2, 200, uiKey('countdown_3')).setVisible(false) : null;
    layer.add([this.timeText, this.infoText, this.chipText, this.cornerText, this.feedText, this.bannerText]);
    if (this.countdownImg) layer.add(this.countdownImg);

    // Stamina: the delivered frame with the fill cropped to the current value.
    const sy = 64;
    this.staminaFallback = scene.add.graphics();
    layer.add(this.staminaFallback);
    if (has(uiKey('stamina_frame')) && has(uiKey('stamina_fill'))) {
      this.staminaFrame = scene.add.image(16, sy, uiKey('stamina_frame')).setOrigin(0, 0).setScale(ART * 0.75);
      this.staminaFill = scene.add.image(16 + 8 * ART * 0.75, sy + 8 * ART * 0.75, uiKey('stamina_fill')).setOrigin(0, 0).setScale(ART * 0.75);
      layer.add([this.staminaFill, this.staminaFrame]);
    } else {
      this.staminaFrame = null;
      this.staminaFill = null;
    }

    this.pageText = scene.add.text(0, VIEW.height - 34, '', outlined(12)).setOrigin(0, 0.5);
    layer.add(this.pageText);
    this.flapSlot = this.makeSlot(fxKey('feather'), 'F');
    if (opts.items) for (let i = 0; i < MAX_SLOTS; i++) this.slots.push(this.makeSlot(null, String(i + 1)));
    else this.flapSlot.box.setVisible(false);
  }

  private makeSlot(icon: string | null, key: string): SlotView {
    const s = this.scene;
    const bg = s.textures.exists(uiKey('panel')) ? s.add.nineslice(0, 0, uiKey('panel'), undefined, SLOT * 2, SLOT * 2, 20, 20, 20, 20).setScale(0.5).setAlpha(0.92) : s.add.rectangle(0, 0, SLOT, SLOT, 0x3b2352, 0.85);
    const img = s.add.image(0, 0, icon && s.textures.exists(icon) ? icon : '__DEFAULT').setVisible(!!icon);
    const keyText = s.add.text(-SLOT / 2 + 4, -SLOT / 2 + 2, key, outlined(10, { color: '#ffe082' }));
    const count = s.add.text(SLOT / 2 - 4, SLOT / 2 - 2, '', outlined(12)).setOrigin(1, 1);
    const cooldown = s.add.graphics();
    const box = s.add.container(0, VIEW.height - 34, [bg, img, cooldown, keyText, count]);
    this.layer.add(box);
    const view = { box, bg, icon: img, key: keyText, count, cooldown };
    this.fitIcon(view);
    return view;
  }

  private fitIcon(v: SlotView): void {
    const size = Math.max(v.icon.width, v.icon.height) || 1;
    v.icon.setScale((SLOT - 10) / size);
  }

  time(seconds: number): void {
    const text = `${seconds.toFixed(seconds < 100 ? 2 : 1)} s`;
    if (this.timeText.text !== text) this.timeText.setText(text);
  }

  info(text: string): void {
    if (this.infoText.text !== text) this.infoText.setText(text);
  }

  chips(text: string): void {
    if (this.chipText.text !== text) this.chipText.setText(text);
  }

  corner(text: string): void {
    if (this.cornerText.text !== text) this.cornerText.setText(text);
  }

  /** Stamina 0…1; blinks below 20 %, turns red while exhausted. */
  stamina(ratio: number, exhausted: boolean): void {
    const r = Phaser.Math.Clamp(ratio, 0, 1);
    const blink = (exhausted || r < 0.2) && Math.floor(this.scene.time.now / 180) % 2 === 0;
    if (this.staminaFill && this.staminaFrame) {
      this.staminaFill.setCrop(0, 0, this.staminaFill.width * r, this.staminaFill.height);
      this.staminaFill.setTint(exhausted ? 0xff5252 : 0xffffff).setAlpha(blink ? 0.5 : 1);
      this.staminaFrame.x = 16 + (exhausted ? Phaser.Math.Between(-1, 1) : 0);
      return;
    }
    this.staminaFallback.clear().fillStyle(0x000000, 0.35).fillRect(16, 64, 200, 10).fillStyle(exhausted ? 0xe53935 : 0x43a047, blink ? 0.5 : 1).fillRect(16, 64, 200 * r, 10);
  }

  /** Place in the race; the badge pops when it changes. */
  place(place: number, total: number): void {
    if (!this.badge || !this.badgeText) return;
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
    void total;
  }

  /** Item slots (icons, key, count; empty ones greyed) and the flap cooldown; centred at the bottom. */
  items(slots: HudSlot[], page: { page: number; pages: number }, flap: { cooldown: number; max: number } | null): void {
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
      const tex = iconKey(slot.id);
      if (this.scene.textures.exists(tex) && v.icon.texture.key !== tex) {
        v.icon.setTexture(tex).setVisible(true);
        this.fitIcon(v);
      }
      v.key.setText(slot.key);
      v.count.setText(`×${slot.count}`);
      v.box.setAlpha(slot.count > 0 ? 1 : 0.4);
    });
    const last = x + (shown.length - 1) * (SLOT + GAP);
    this.pageText.setText(page.pages > 1 ? `Tab ▸ ${page.page + 1}/${page.pages}` : '').setX(last + SLOT / 2 + 10);
  }

  /** Pop on the slot of an item that was just used. */
  used(index: number): void {
    const v = this.slots[index];
    if (v) this.scene.tweens.add({ targets: v.box, scale: { from: 1.25, to: 1 }, duration: 180, ease: 'Back.Out' });
  }

  private drawCooldown(v: SlotView, f: number): void {
    const g = v.cooldown.clear();
    if (f <= 0) return;
    g.fillStyle(0x000000, 0.5).slice(0, 0, SLOT / 2 - 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f, false).fillPath();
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

  feed(lines: string[]): void {
    const text = lines.join('\n');
    if (this.feedText.text !== text) this.feedText.setText(text);
  }
}
