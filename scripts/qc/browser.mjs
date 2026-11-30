/**
 * Headless browser for the quality-control agents (.claude/agents/qc-*.md): each agent launches its own instance, so
 * several can look at the game at the same time. Uses Playwright's cached Chromium (installed once by any Playwright
 * tool) or the browser in $QC_CHROMIUM.
 *
 *   import { open, teleport, shot, hold } from './scripts/qc/browser.mjs';
 *   const { page, close } = await open('/dev/sandbox?level=track');
 *   await teleport(page, 120);                        // tile x, standing on the floor row
 *   await shot(page, 'qc-out/buero-120.png');
 *   await hold(page, ['KeyD', 'ShiftLeft'], 1500);    // run right while sprinting for 1.5 s
 *   await close();
 *
 * The dev pages (/dev/...) need `npm run dev:web` on :5173; the full flow (login, shop, race) runs on :8080.
 */
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

function chromiumPath() {
  if (process.env.QC_CHROMIUM) return process.env.QC_CHROMIUM;
  const cache = [join(homedir(), 'Library/Caches/ms-playwright'), join(homedir(), '.cache/ms-playwright')].find(existsSync);
  if (!cache) throw new Error('no Playwright Chromium found: run `npx playwright install chromium-headless-shell` or set QC_CHROMIUM');
  for (const dir of readdirSync(cache).filter((d) => d.startsWith('chromium')).sort().reverse()) {
    for (const sub of readdirSync(join(cache, dir))) {
      for (const exe of ['chrome-headless-shell', 'Chromium.app/Contents/MacOS/Chromium', 'chrome']) {
        const p = join(cache, dir, sub, exe);
        if (existsSync(p)) return p;
      }
    }
  }
  throw new Error(`no Chromium executable under ${cache}`);
}

/** Opens a page (path on :5173 by default, or a full URL) and waits until the game has booted. */
export async function open(path, { width = 1280, height = 720, wait = 5000 } = {}) {
  const browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(path.startsWith('http') ? path : `http://localhost:5173${path}`);
  await page.waitForTimeout(wait);
  return { page, errors, close: () => browser.close() };
}

/** Active Phaser scene of the dev pages (exposed as window.__game in dev builds). */
export const scene = (page, fn, arg) => page.evaluate(([src, a]) => new Function('s', 'a', src)(window.__game.scene.getScenes(true)[0], a), [`return (${fn})(s, a)`, arg]);

/** Puts the chicken at tile x (`floorRow` = walkable row, default the track's floor row 32), standing still. */
export const teleport = (page, tx, floorRow = 32, settle = 700) =>
  scene(page, (s, a) => { s.player.x = a.tx * 32; s.player.y = a.row * 32 - 70; s.player.vx = 0; s.player.vy = 0; }, { tx, row: floorRow }).then(() => page.waitForTimeout(settle));

/** Holds keys (KeyboardEvent.code, e.g. KeyD, ArrowRight, Space, ShiftLeft) for `ms`, then releases them. */
export async function hold(page, keys, ms) {
  for (const k of keys) await page.keyboard.down(k);
  await page.waitForTimeout(ms);
  for (const k of [...keys].reverse()) await page.keyboard.up(k);
}

/** Screenshot of the game canvas only. */
export const shot = (page, path) => page.locator('canvas').first().screenshot({ path });
