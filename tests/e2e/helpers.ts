import { expect, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
type W = Window & { __game?: any; __numboGame?: any; __services?: any };

export const SAVE_KEY = 'numbo-math-adventure-save';

/** Collects console errors and uncaught exceptions for the whole test. */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  return errors;
}

export async function activeScenes(page: Page): Promise<string[]> {
  return page.evaluate(() => ((window as W).__game?.scene.getScenes(true) ?? []).map((s: any) => s.sys.settings.key as string));
}

export async function waitForScene(page: Page, key: string, timeout = 30_000): Promise<void> {
  await page.waitForFunction((k) => !!(window as W).__game?.scene.isActive(k), key, { timeout });
}

/** Open the game in test mode (exposes window.__game and the autopilot hooks). */
export async function openGame(page: Page, query = ''): Promise<void> {
  await page.goto(`/?test=1${query ? `&${query}` : ''}`);
  await page.waitForFunction(() => !!(window as W).__game, null, { timeout: 30_000 });
}

export async function startLevel(page: Page, level: number): Promise<void> {
  await openGame(page, `level=${level}`);
  await page.waitForFunction(() => !!(window as W).__numboGame?.player, null, { timeout: 30_000 });
  await page.waitForTimeout(600);
}

/** Map a point in game coordinates to page coordinates (the game size follows the screen shape). */
export async function gamePoint(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  return page.evaluate(([gx, gy]) => {
    const game = (window as W).__game;
    const r = (game.canvas as HTMLCanvasElement).getBoundingClientRect();
    return { x: r.left + (gx / game.scale.width) * r.width, y: r.top + (gy / game.scale.height) * r.height };
  }, [x, y]);
}

export async function clickGame(page: Page, x: number, y: number): Promise<void> {
  const p = await gamePoint(page, x, y);
  await page.mouse.click(p.x, p.y);
}

/** Centre (game coordinates) of the visible button whose accessible label starts with `label`. */
export async function buttonPoint(page: Page, label: string): Promise<{ x: number; y: number }> {
  const pt = await page.evaluate((lbl) => {
    const game = (window as W).__game;
    const scenes = game.scene.getScenes(true).reverse();
    const walk = (list: any[]): any => {
      for (const o of list) {
        const name: string | undefined = o.getData?.('ui');
        if (name?.startsWith(`button:${lbl}`) && o.visible) return o;
        if (o.list) { const f = walk(o.list); if (f) return f; }
      }
      return null;
    };
    for (const s of scenes) {
      const b = walk(s.children.list);
      if (b) { const m = b.getWorldTransformMatrix(); return { x: m.tx, y: m.ty }; }
    }
    return null;
  }, label);
  expect(pt, `button "${label}"`).not.toBeNull();
  return pt!;
}

/** Click a game button by its label through a real mouse click. */
export async function clickButton(page: Page, label: string): Promise<void> {
  const p = await buttonPoint(page, label);
  await clickGame(page, p.x, p.y);
}

/**
 * Play the current level with the autopilot: each step places Numbo next to the right
 * block / switch / door / coin and performs the action through real physics and collisions.
 */
export async function autoplayLevel(page: Page, maxSteps = 80): Promise<string[]> {
  const log: string[] = [];
  for (let i = 0; i < maxSteps; i++) {
    if (await page.evaluate(() => (window as W).__game.scene.isActive('Results'))) return log;
    const r = await page.evaluate(() => (window as W).__numboGame?.testAutoStep() ?? 'no-game');
    log.push(r);
    await page.waitForTimeout(700);
  }
  await waitForScene(page, 'Results', 10_000);
  return log;
}

export async function noScroll(page: Page): Promise<void> {
  const dims = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
    iw: window.innerWidth, ih: window.innerHeight, sx: window.scrollX, sy: window.scrollY,
  }));
  expect(dims.sw).toBeLessThanOrEqual(dims.iw);
  expect(dims.sh).toBeLessThanOrEqual(dims.ih);
  expect(dims.sx).toBe(0);
  expect(dims.sy).toBe(0);
}
