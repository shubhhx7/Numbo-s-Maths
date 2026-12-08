import { expect, test, type Browser } from '@playwright/test';
import { noScroll, trackErrors, waitForScene } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
const VIEWPORTS = [
  { name: 'desktop-1920x1080', width: 1920, height: 1080, touch: false },
  { name: 'laptop-1366x768', width: 1366, height: 768, touch: false },
  { name: 'laptop-1280x720', width: 1280, height: 720, touch: false },
  { name: 'tablet-1024x768', width: 1024, height: 768, touch: true },
  { name: 'tablet-1180x820', width: 1180, height: 820, touch: true },
  { name: 'tablet-portrait-768x1024', width: 768, height: 1024, touch: true },
  { name: 'phone-landscape-844x390', width: 844, height: 390, touch: true },
  { name: 'phone-landscape-915x412', width: 915, height: 412, touch: true },
  { name: 'phone-landscape-667x375', width: 667, height: 375, touch: true },
  { name: 'phone-landscape-640x360', width: 640, height: 360, touch: true },
  { name: 'phone-portrait-390x844', width: 390, height: 844, touch: true },
  { name: 'phone-portrait-360x640', width: 360, height: 640, touch: true },
];

async function newPage(browser: Browser, v: (typeof VIEWPORTS)[number]) {
  const context = await browser.newContext({ viewport: { width: v.width, height: v.height }, hasTouch: v.touch, isMobile: v.touch, deviceScaleFactor: 1 });
  return { context, page: await context.newPage() };
}

for (const v of VIEWPORTS) {
  test(`responsive layout ${v.name}`, async ({ browser }) => {
    const { context, page } = await newPage(browser, v);
    const errors = trackErrors(page);
    const portrait = v.height > v.width;

    // Menu
    await page.goto('/?test=1');
    await page.waitForFunction(() => !!(window as any).__game?.scene.isActive('MainMenu'), null, { timeout: 30_000 });
    await page.waitForTimeout(800);
    await noScroll(page);
    const canvas = await page.evaluate(() => { const r = (window as any).__game.canvas.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    expect(canvas.x).toBeGreaterThanOrEqual(-1);
    expect(canvas.y).toBeGreaterThanOrEqual(-1);
    expect(canvas.x + canvas.w).toBeLessThanOrEqual(v.width + 1);
    expect(canvas.y + canvas.h).toBeLessThanOrEqual(v.height + 1);
    // The game fills the whole screen (no letterbox strips) without distortion.
    const aspect = v.width / v.height;
    if (aspect >= 1.25 && aspect <= 2.4) {
      expect(canvas.w).toBeGreaterThan(v.width - 2);
      expect(canvas.h).toBeGreaterThan(v.height - 2);
    }
    const size = await page.evaluate(() => ({ w: (window as any).__game.scale.width, h: (window as any).__game.scale.height }));
    expect(Math.abs(size.w / size.h - canvas.w / canvas.h)).toBeLessThan(0.01);
    expect(size.w).toBeGreaterThanOrEqual(1280);
    expect(size.h).toBeGreaterThanOrEqual(720);
    // No overlapping UI on the menu.
    expect(await page.evaluate(() => (window as any).__layoutAudit())).toEqual([]);
    const smallPortrait = portrait && Math.min(v.width, v.height) < 600;
    expect(await page.locator('#rotate-overlay').isVisible()).toBe(smallPortrait);
    await page.screenshot({ path: `test-results/responsive-${v.name}-menu.png` });

    // Gameplay
    await page.goto('/?test=1&level=1');
    await page.waitForFunction(() => !!(window as any).__numboGame?.player, null, { timeout: 30_000 });
    await page.waitForTimeout(3200);
    await noScroll(page);
    if (v.touch && portrait) {
      await expect(page.locator('#rotate-overlay')).toBeVisible();
      expect(await page.evaluate(() => (window as any).__numboGame.scene.isPaused())).toBe(true);
    } else {
      await expect(page.locator('#rotate-overlay')).toBeHidden();
      expect(await page.evaluate(() => (window as any).__numboGame.scene.isPaused())).toBe(false);
    }
    if (v.touch && !portrait) {
      await expect(page.locator('#touch-controls')).toBeVisible();
      for (const sel of ['.touch-left', '.touch-right', '#touch-jump', '#btn-pause']) {
        const box = await page.locator(sel).boundingBox();
        expect(box, sel).not.toBeNull();
        expect(box!.width, `${sel} width`).toBeGreaterThanOrEqual(48);
        expect(box!.height, `${sel} height`).toBeGreaterThanOrEqual(48);
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.y).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(v.width);
        expect(box!.y + box!.height).toBeLessThanOrEqual(v.height);
      }
      // Hold the on-screen right button with a touch pointer: Numbo walks right.
      const x0 = await page.evaluate(() => (window as any).__numboGame.player.x);
      const right = (await page.locator('.touch-right').boundingBox())!;
      const pt = { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: right.x + right.width / 2, clientY: right.y + right.height / 2, bubbles: true };
      await page.locator('#touch-move').dispatchEvent('pointerdown', pt);
      await page.waitForTimeout(600);
      await page.locator('#touch-move').dispatchEvent('pointerup', pt);
      const x1 = await page.evaluate(() => (window as any).__numboGame.player.x);
      expect(x1).toBeGreaterThan(x0 + 60);
      // Jump button with a second pointer.
      const jump = (await page.locator('#touch-jump').boundingBox())!;
      const jp = { pointerId: 8, pointerType: 'touch', isPrimary: false, clientX: jump.x + jump.width / 2, clientY: jump.y + jump.height / 2, bubbles: true };
      const y0 = await page.evaluate(() => (window as any).__numboGame.player.y);
      await page.locator('#touch-jump').dispatchEvent('pointerdown', jp);
      await page.waitForTimeout(160);
      const y1 = await page.evaluate(() => (window as any).__numboGame.player.y);
      await page.locator('#touch-jump').dispatchEvent('pointerup', jp);
      expect(y1).toBeLessThan(y0 - 15);
    }
    if (!v.touch) await expect(page.locator('#touch-controls')).toBeHidden();
    // HUD never overlaps itself, the touch controls or the pause / full-screen buttons.
    if (!portrait) expect(await page.evaluate(() => (window as any).__layoutAudit())).toEqual([]);
    await page.screenshot({ path: `test-results/responsive-${v.name}-game.png` });

    // Rotating a phone/tablet to portrait during play pauses; rotating back resumes (no user pause).
    if (v.touch && !portrait) {
      await page.setViewportSize({ width: v.height, height: v.width });
      await page.waitForTimeout(700);
      await expect(page.locator('#rotate-overlay')).toBeVisible();
      expect(await page.evaluate(() => (window as any).__numboGame.scene.isPaused())).toBe(true);
      await page.setViewportSize({ width: v.width, height: v.height });
      await page.waitForTimeout(700);
      await expect(page.locator('#rotate-overlay')).toBeHidden();
      expect(await page.evaluate(() => (window as any).__numboGame.scene.isPaused())).toBe(false);
      // With the pause menu open, rotating back must NOT resume the game.
      await page.evaluate(() => (window as any).__numboGame.openPauseMenu());
      await page.setViewportSize({ width: v.height, height: v.width });
      await page.waitForTimeout(700);
      await page.setViewportSize({ width: v.width, height: v.height });
      await page.waitForTimeout(700);
      expect(await page.evaluate(() => (window as any).__numboGame.scene.isPaused())).toBe(true);
      await waitForScene(page, 'Pause');
    }
    expect(errors).toEqual([]);
    await context.close();
  });
}
