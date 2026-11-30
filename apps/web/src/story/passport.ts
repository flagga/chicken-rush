import { portrait } from '../game/portrait';
import type { Appearance } from '../game/appearance';

/**
 * The chicken passport (Hühnerpass, docs/UX_PLAN.md §4): a card as PNG — the chicken as it ran, its names, its title
 * and place, the equipment it wore. Golden frame for the Golden Chicken. No quiz answers on it (GAME_DESIGN §10).
 */
export interface Passport {
  look: Appearance;
  chickenName: string;
  name: string;
  title: string;
  place: number | null;
  golden: boolean;
  lines: string[];
}

const W = 900;
const H = 560;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export async function passportPng(p: Passport): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  await document.fonts?.load('600 40px Fredoka');
  const ink = '#3b2352';
  const frame = p.golden ? '#ffc83d' : '#a8662f';

  // Card with a wooden (or golden) frame and a cream inside.
  round(ctx, 0, 0, W, H, 36);
  ctx.fillStyle = frame;
  ctx.fill();
  round(ctx, 18, 18, W - 36, H - 36, 26);
  ctx.fillStyle = '#fff8e7';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = ink;
  ctx.stroke();

  // Header band.
  round(ctx, 40, 36, W - 80, 64, 18);
  ctx.fillStyle = p.golden ? '#ffe082' : '#f2cd84';
  ctx.fill();
  ctx.fillStyle = ink;
  ctx.font = '600 36px Fredoka, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🐔 Hühnerpass · Cyberhouse-Stall', W / 2, 80);

  // The chicken on a little straw circle.
  ctx.fillStyle = '#f3cf86';
  ctx.beginPath();
  ctx.ellipse(220, 450, 150, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  const img = await loadImage(await portrait(p.look, { golden: p.golden, pose: p.golden ? 'celebrate' : 'idle' }));
  if (img) ctx.drawImage(img, 60, 120, 320, 320);

  // Names, title, place and the lines.
  ctx.textAlign = 'left';
  ctx.fillStyle = ink;
  ctx.font = '600 46px Fredoka, sans-serif';
  ctx.fillText(p.chickenName, 410, 175, W - 450);
  ctx.font = '500 26px Fredoka, sans-serif';
  ctx.fillStyle = '#5e4777';
  ctx.fillText(p.name, 410, 212, W - 450);
  ctx.font = '600 30px Fredoka, sans-serif';
  round(ctx, 405, 235, Math.min(W - 450, 34 + ctx.measureText(p.title).width), 54, 27);
  ctx.fillStyle = p.golden ? '#ffc83d' : '#e8650f';
  ctx.fill();
  ctx.fillStyle = p.golden ? ink : '#fff';
  ctx.fillText(p.title, 422, 272, W - 480);
  ctx.fillStyle = ink;
  ctx.font = '500 28px Fredoka, sans-serif';
  p.lines.forEach((line, i) => ctx.fillText(line, 410, 335 + i * 40, W - 450));

  // The equipment it wore, as icons along the bottom.
  const icons = await Promise.all(p.look.equipment.map((id) => loadImage(`/art/icons/icon_${id}.png`)));
  icons.forEach((icon, i) => icon && ctx.drawImage(icon, 410 + i * 70, 450, 60, 60));
  return canvas.toDataURL('image/png');
}
