import { expect, test } from '@playwright/test';
import { activeScenes, clickGame, openGame, SAVE_KEY, startLevel, trackErrors, waitForScene } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
const state = (page: import('@playwright/test').Page) => page.evaluate(() => (window as any).__numboGame.testState());

test.describe('controls, mistakes and pausing', () => {
  test('keyboard: walk right and jump', async ({ page }) => {
    const errors = trackErrors(page);
    await startLevel(page, 1);
    await page.locator('canvas').focus();
    const s0 = await state(page);
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(700);
    await page.keyboard.up('ArrowRight');
    const s1 = await state(page);
    expect(s1.player.x).toBeGreaterThan(s0.player.x + 80);
    await page.keyboard.down('Space');
    await page.waitForTimeout(180);
    const s2 = await state(page);
    await page.keyboard.up('Space');
    expect(s2.player.y).toBeLessThan(s1.player.y - 20);
    expect(errors).toEqual([]);
  });

  test('wrong answers never cost hearts and give progressive hints', async ({ page }) => {
    await startLevel(page, 2);
    for (let k = 0; k < 2; k++) {
      await page.evaluate(() => {
        const g = (window as any).__numboGame; const ch = g.challenges[0];
        const wrong = ch.blocks.find((b: any) => String(b.value) !== String(ch.question.answer) && b.blockState === 'idle');
        g.player.respawnAt(wrong.x, ch.layout.ground * 64 - 2);
        setTimeout(() => { g.inputs.pressVirtualJump(); g.inputs.virtual.jump = true; }, 100);
        setTimeout(() => { g.inputs.virtual.jump = false; }, 600);
      });
      await page.waitForTimeout(1500);
    }
    const info = await page.evaluate(() => { const g = (window as any).__numboGame; const ch = g.challenges[0]; return { attempts: ch.attempts, hint: ch.hintLevel, hearts: g.hearts, solved: ch.solved }; });
    expect(info).toEqual({ attempts: 2, hint: 2, hearts: 3, solved: false });
    await page.screenshot({ path: 'test-results/hint-visual.png' });
  });

  test('counting challenge: too many coins, put one back, then the gate opens', async ({ page }) => {
    await startLevel(page, 1);
    const result = await page.evaluate(async () => {
      const g = (window as any).__numboGame; const ch = g.challenges[0];
      const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
      for (const coin of ch.coins.slice(0, ch.target + 1)) { g.player.respawnAt(coin.x, coin.y + 30); await wait(250); }
      const over = ch.count;
      // Walk into the gate check with one too many: gate stays shut.
      g.player.respawnAt(ch.checkZone.x - 70, ch.layout.ground * 64 - 2); g.inputs.virtual.right = true; await wait(900); g.inputs.virtual.right = false;
      const solvedWhenOver = ch.solved;
      // Bump the "-1" block once.
      g.player.respawnAt(ch.putBack.x, ch.layout.ground * 64 - 2); await wait(100);
      g.inputs.pressVirtualJump(); g.inputs.virtual.jump = true; await wait(500); g.inputs.virtual.jump = false; await wait(800);
      const afterPutBack = ch.count;
      g.player.respawnAt(ch.checkZone.x - 70, ch.layout.ground * 64 - 2); g.inputs.virtual.right = true; await wait(900); g.inputs.virtual.right = false;
      return { target: ch.target, over, solvedWhenOver, afterPutBack, solved: ch.solved, hearts: g.hearts };
    });
    expect(result.over).toBe(result.target + 1);
    expect(result.solvedWhenOver).toBe(false);
    expect(result.afterPutBack).toBe(result.target);
    expect(result.solved).toBe(true);
    expect(result.hearts).toBe(3);
  });

  for (const [level, axis] of [[2, 'x'], [3, 'y']] as const) {
    test(`moving platform (${axis}) carries Numbo and keeps moving back and forth (level ${level})`, async ({ page }) => {
      await startLevel(page, level);
      const r = await page.evaluate(async (ax) => {
        const g = (window as any).__numboGame;
        const wait = (ms: number) => new Promise((res) => setTimeout(res, ms));
        const mp = g.platforms.find((m: any) => m.axis === ax);
        // Stand Numbo on the platform.
        g.player.respawnAt(mp.x + 32, mp.body.top - 4);
        await wait(400);
        const samples: { px: number; py: number; mx: number; my: number; grounded: boolean }[] = [];
        for (let i = 0; i < 24; i++) {
          samples.push({ px: g.player.x, py: g.player.y, mx: mp.x, my: mp.y, grounded: g.player.grounded });
          await wait(250);
        }
        return samples;
      }, axis);
      const key = axis === 'x' ? 'mx' : 'my';
      const pkey = axis === 'x' ? 'px' : 'py';
      const travel = Math.max(...r.map((s) => s[key])) - Math.min(...r.map((s) => s[key]));
      expect(travel, 'platform moves').toBeGreaterThan(100);
      // Numbo stays on top and moves with it (offset to the platform barely changes).
      const offsets = r.map((s) => s[pkey] - s[key]);
      expect(Math.max(...offsets) - Math.min(...offsets), 'rider offset drift').toBeLessThan(axis === 'x' ? 24 : 40);
      expect(r.filter((s) => s.grounded).length).toBeGreaterThan(r.length * 0.7);
      // It turns around: direction changes at least once in 6 seconds.
      const dirs = r.slice(1).map((s, i) => Math.sign(s[key] - r[i][key])).filter((d) => d !== 0);
      expect(new Set(dirs).size).toBe(2);
    });
  }

  test('Escape opens the pause menu, Keep playing resumes', async ({ page }) => {
    await startLevel(page, 1);
    await page.locator('canvas').focus();
    await page.keyboard.press('Escape');
    await waitForScene(page, 'Pause');
    expect((await state(page)).paused).toBe(true);
    await page.screenshot({ path: 'test-results/pause-menu.png' });
    await clickGame(page, 640, 200); // Keep playing
    await page.waitForTimeout(400);
    const s = await state(page);
    expect(s.paused).toBe(false);
    expect(await activeScenes(page)).not.toContain('Pause');
  });

  test('hiding the tab pauses, and returning does not auto-resume', async ({ page }) => {
    await startLevel(page, 1);
    const setHidden = (hidden: boolean) => page.evaluate((h) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    await setHidden(true);
    await page.waitForTimeout(300);
    await setHidden(false);
    await waitForScene(page, 'Pause');
    await page.waitForTimeout(500);
    const s = await state(page);
    expect(s.menuOpen).toBe(true);
    expect(s.paused).toBe(true);
  });

  test('pause menu: restart level and choose level', async ({ page }) => {
    await startLevel(page, 2);
    await page.evaluate(() => (window as any).__numboGame.openPauseMenu());
    await waitForScene(page, 'Pause');
    await clickGame(page, 640, 392); // Restart level
    await page.waitForFunction(() => (window as any).__numboGame?.levelId === 2 && !(window as any).__numboGame.scene.isPaused());
    await page.evaluate(() => (window as any).__numboGame.openPauseMenu());
    await waitForScene(page, 'Pause');
    await clickGame(page, 640, 484); // Choose level
    await waitForScene(page, 'WorldMap');
    expect(await activeScenes(page)).not.toContain('Game');
  });

  test('a corrupted save is backed up and the game still starts', async ({ page }) => {
    await page.goto('/?test=1');
    await page.evaluate((k) => localStorage.setItem(k, '{not valid json'), SAVE_KEY);
    const errors = trackErrors(page);
    await openGame(page);
    await waitForScene(page, 'MainMenu');
    const backup = await page.evaluate((k) => localStorage.getItem(`${k}-corrupt`), SAVE_KEY);
    expect(backup).toBe('{not valid json');
    expect(errors).toEqual([]);
  });

  test('music and sound toggles persist', async ({ page }) => {
    await openGame(page);
    await waitForScene(page, 'MainMenu');
    await clickGame(page, 80, 650); // music
    await clickGame(page, 180, 650); // sfx
    const s = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}').settings, SAVE_KEY);
    expect(s.music).toBe(false);
    expect(s.sfx).toBe(false);
  });
});
