import { expect, test } from '@playwright/test';
import { activeScenes, autoplayLevel, clickGame, noScroll, openGame, SAVE_KEY, startLevel, trackErrors, waitForScene } from './helpers';

test.describe('menus and progression', () => {
  test('loads, shows the menu and starts the adventure via Play -> story -> level 1', async ({ page }) => {
    const errors = trackErrors(page);
    await openGame(page);
    await waitForScene(page, 'MainMenu');
    await noScroll(page);
    await page.screenshot({ path: 'test-results/flow-menu.png' });
    await clickGame(page, 640, 362); // Play
    await waitForScene(page, 'Intro');
    await clickGame(page, 130, 60); // Skip
    await waitForScene(page, 'Game');
    await waitForScene(page, 'HUD');
    const save = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}'), SAVE_KEY);
    expect(save.introSeen).toBe(true);
    expect(save.levels['1'].plays).toBe(1);
    expect(errors).toEqual([]);
  });

  test('keyboard navigation works on the main menu', async ({ page }) => {
    await openGame(page);
    await waitForScene(page, 'MainMenu');
    await page.locator('canvas').focus();
    await page.keyboard.press('ArrowDown'); // focus Play
    await page.keyboard.press('Enter');
    await waitForScene(page, 'Intro');
  });

  test('world map: only level 1 is unlocked on a new save', async ({ page }) => {
    await openGame(page, 'scene=WorldMap');
    await waitForScene(page, 'WorldMap');
    await page.screenshot({ path: 'test-results/flow-map-new.png' });
    // Clicking locked level 3 does nothing.
    await clickGame(page, 650, 460);
    await page.waitForTimeout(600);
    expect(await activeScenes(page)).toContain('WorldMap');
    // Level 1 starts.
    await clickGame(page, 170, 470);
    await waitForScene(page, 'Game');
  });

  for (const level of [1, 2, 3, 4, 5]) {
    test(`level ${level} can be completed through real physics (autopilot)`, async ({ page }) => {
      const errors = trackErrors(page);
      await startLevel(page, level);
      const st = await page.evaluate(() => (window as any).__numboGame.testState());
      expect(st.challenges.length).toBeGreaterThanOrEqual(4);
      const log = await autoplayLevel(page);
      await waitForScene(page, 'Results');
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `test-results/results-level${level}.png` });
      const save = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}'), SAVE_KEY);
      expect(save.levels[String(level)].completed, log.join(' ')).toBe(true);
      expect(save.levels[String(level)].storyStar).toBe(true);
      expect(save.levels[String(level)].bestStars).toBeGreaterThanOrEqual(1);
      // Each test starts from a fresh save, so finishing level N unlocks exactly N + 1 (there is no level 6).
      if (level < 5) expect(save.unlockedLevel).toBe(level + 1);
      expect(errors).toEqual([]);
    });
  }

  test('finishing all five levels unlocks the finale with a learning summary', async ({ page }) => {
    const errors = trackErrors(page);
    await openGame(page);
    await waitForScene(page, 'MainMenu');
    for (let level = 1; level <= 5; level++) {
      await page.evaluate((l) => { const g = (window as any).__game; g.scene.getScenes(true).forEach((s: any) => s.scene.stop()); g.scene.start('Game', { levelId: l }); }, level);
      await page.waitForFunction((l) => (window as any).__numboGame?.levelId === l && !!(window as any).__numboGame.player, level);
      await page.waitForTimeout(500);
      await autoplayLevel(page);
      await waitForScene(page, 'Results');
    }
    await page.waitForTimeout(1500);
    await clickGame(page, 640, 630); // "Bring the stars home!"
    await waitForScene(page, 'Final');
    await page.waitForTimeout(2500);
    await page.screenshot({ path: 'test-results/final.png' });
    const save = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}'), SAVE_KEY);
    expect(save.finaleSeen).toBe(true);
    expect(Object.values(save.levels).every((l: any) => l.completed && l.storyStar)).toBe(true);
    expect(errors).toEqual([]);
  });
});
