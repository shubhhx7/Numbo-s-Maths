// Visual QA: captures every screen at every target resolution.
// Usage: node scripts/screenshots.mjs <baseURL> <outDir> [viewportFilter] [screenFilter]
// Run against `vite preview` (production build) or the dev server.
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const [baseURL = 'http://localhost:4173', outDir = 'screenshots', vpFilter = '', screenFilter = ''] = process.argv.slice(2);

export const VIEWPORTS = [
  { name: '1920x1080', width: 1920, height: 1080, touch: false },
  { name: '1366x768', width: 1366, height: 768, touch: false },
  { name: '1280x720', width: 1280, height: 720, touch: false },
  { name: '1024x768', width: 1024, height: 768, touch: true },
  { name: '1180x820', width: 1180, height: 820, touch: true },
  { name: '844x390', width: 844, height: 390, touch: true },
  { name: '915x412', width: 915, height: 412, touch: true },
  { name: '667x375', width: 667, height: 375, touch: true },
  { name: '640x360', width: 640, height: 360, touch: true },
  { name: '390x844', width: 390, height: 844, touch: true },
  { name: '360x640', width: 360, height: 640, touch: true },
];

const RESULTS = {
  levelId: 2, coins: 14, totalCoins: 18, questions: 5, firstTry: 4, hints: 1, stars: 2,
  starReasons: [{ earned: true, text: 'You finished the level!' }, { earned: true, text: 'Most answers right first time' }, { earned: false, text: 'Next time: collect all the coins' }],
  message: 'Great counting!', unlockedNew: true, challenges: 3, timeSec: 120, topics: ['add'],
};

const SCREENS = [
  { name: '01-menu', query: '', wait: 'MainMenu' },
  { name: '02-intro', query: 'scene=Intro', wait: 'Intro' },
  { name: '03-intro-p3', query: 'scene=Intro', wait: 'Intro', act: async (p) => { for (let i = 0; i < 2; i++) await p.evaluate(() => window.__game.scene.getScene('Intro').advance()); } },
  { name: '04-howto', query: 'scene=HowToPlay', wait: 'HowToPlay' },
  { name: '05-map', query: 'scene=WorldMap', wait: 'WorldMap' },
  { name: '06-game-banner', query: 'level=1', wait: 'HUD', delay: 900 },
  { name: '07-game', query: 'level=1', wait: 'HUD', delay: 3600 },
  { name: '08-question', query: 'level=1', wait: 'HUD', delay: 3400, act: async (p) => { await p.evaluate(() => window.__numboGame.testAutoStep()); await p.waitForTimeout(900); } },
  { name: '09-hint', query: 'level=1', wait: 'HUD', delay: 3400, act: async (p) => {
    await p.evaluate(() => window.__numboGame.testAutoStep());
    await p.waitForTimeout(700);
    await p.evaluate(() => { const g = window.__numboGame; const c = g.challenges.find((x) => x.active) ?? g.challenges[0]; if (c?.question) { g.showHint(c.question, 1, 'Count on from the bigger number.'); g.showHint(c.question, 2, 'Count on from the bigger number.'); } });
    await p.waitForTimeout(700);
  } },
  { name: '10-pause', query: 'level=1', wait: 'HUD', delay: 3400, act: async (p) => { await p.evaluate(() => window.__numboGame.openPauseMenu()); await p.waitForTimeout(500); } },
  { name: '11-results', query: 'scene=WorldMap', wait: 'WorldMap', act: async (p) => { await p.evaluate((d) => window.__game.scene.getScene('WorldMap').scene.start('Results', d), RESULTS); await p.waitForTimeout(3200); } },
  { name: '12-final', query: 'scene=Final', wait: 'Final', delay: 3000 },
  { name: '13-level3', query: 'level=3', wait: 'HUD', delay: 3600 },
  { name: '14-level5', query: 'level=5', wait: 'HUD', delay: 3600 },
  { name: '15-level2', query: 'level=2', wait: 'HUD', delay: 3600 },
  { name: '16-level4', query: 'level=4', wait: 'HUD', delay: 3600 },
  // Counting challenge states (level 1 opens with "Collect exactly 5 coins").
  { name: '17-count-too-few', query: 'level=1', wait: 'HUD', delay: 3400, act: async (p) => { await counting(p, 3, 0, true); } },
  { name: '18-count-too-many', query: 'level=1', wait: 'HUD', delay: 3400, act: async (p) => { await counting(p, 7, 0); } },
  { name: '19-count-returning', query: 'level=1', wait: 'HUD', delay: 3400, act: async (p) => { await counting(p, 7, 1); } },
  { name: '20-count-exact', query: 'level=1', wait: 'HUD', delay: 3400, act: async (p) => { await counting(p, 5, 0); } },
  { name: '21-count-solved', query: 'level=1', wait: 'HUD', delay: 3400, act: async (p) => { await counting(p, 5, 0, true, 250); } },
  // A wrong answer on an answer-block challenge: hint line, then the picture hint inside the card.
  { name: '22-wrong-hint', query: 'level=2', wait: 'HUD', delay: 3400, act: async (p) => {
    // Stand in the first unsolved challenge (without answering), then answer wrongly twice.
    await p.evaluate(() => {
      const g = window.__numboGame; const c = g.challenges.find((x) => !x.solved);
      const x = c.x0 + 96; g.player.respawnAt(x, c.layout.ground * 64 - 2);
    });
    await p.waitForTimeout(700);
    await p.evaluate(() => { const g = window.__numboGame; const c = g.challenges.find((x) => !x.solved); if (c) { c.enter(); c.wrong(g.player.x, g.player.y - 100); c.wrong(g.player.x, g.player.y - 100); } });
    await p.waitForTimeout(1100);
  } },
  // World map in different progress states (real saved progress through the progress manager).
  { name: '23-map-partial', query: 'scene=WorldMap', wait: 'WorldMap', act: async (p) => { await mapProgress(p, [3, 2]); } },
  { name: '24-map-complete', query: 'scene=WorldMap', wait: 'WorldMap', act: async (p) => { await mapProgress(p, [3, 2, 3, 1, 2]); } },
];

/** Drive the level-1 counting challenge to a state: collect n coins, bump "-1" `back` times, optionally walk to the gate. */
async function counting(p, n, back, check = false, wait = 900) {
  await p.evaluate(() => window.__numboGame.testAutoStep());
  await p.waitForTimeout(600);
  await p.evaluate(({ n, back, check }) => {
    const g = window.__numboGame;
    const c = g.challenges.find((x) => x.layout.def.kind === 'counting');
    if (!c) return;
    c.enter();
    for (const coin of c.coins) { if (c.count >= n) break; if (!coin.collected) c.collect(coin); }
    for (let i = 0; i < back; i++) { c.busyUntil = 0; c.onPutBack(); }
    if (check) c.check();
  }, { n, back, check });
  await p.waitForTimeout(wait);
}

/** Complete levels with the given best stars (level 1 first), then reopen the world map. */
async function mapProgress(p, stars) {
  await p.evaluate((stars) => {
    const pm = window.__services.progress;
    stars.forEach((s, i) => pm.recordLevelComplete(i + 1, 10, 12, s));
    window.__game.scene.getScene('WorldMap').scene.restart({ resized: true });
  }, stars);
  await p.waitForTimeout(1500);
}

const gpuArgs = process.platform === 'win32' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : [];
fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ args: gpuArgs });
const problems = [];
for (const v of VIEWPORTS.filter((x) => !vpFilter || vpFilter.split(',').includes(x.name))) {
  const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, hasTouch: v.touch, isMobile: v.touch, deviceScaleFactor: 1 });
  for (const s of SCREENS.filter((x) => !screenFilter || x.name.includes(screenFilter))) {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => problems.push(`${v.name} ${s.name}: ${e.message}`));
    try {
      await page.goto(`${baseURL}/?test=1${s.query ? `&${s.query}` : ''}`);
      await page.waitForFunction((k) => !!window.__game?.scene.isActive(k), s.wait, { timeout: 30_000 });
      await page.waitForTimeout(s.delay ?? 1200);
      if (s.act) await s.act(page);
      await page.screenshot({ path: path.join(outDir, `${v.name}-${s.name}.png`) });
      // Report layout issues collected by the in-game layout auditor (if present).
      const audit = await page.evaluate(() => window.__layoutAudit?.() ?? null);
      if (audit?.length) problems.push(`${v.name} ${s.name}: ${audit.join('; ')}`);
      // The world map also checks its own composition (trail, landmarks, Numbo).
      const mapIssues = await page.evaluate(() => (window.__game.scene.isActive('WorldMap') ? window.__game.scene.getScene('WorldMap').layoutIssues : null) ?? []);
      if (mapIssues.length) problems.push(`${v.name} ${s.name} map: ${mapIssues.join('; ')}`);
    } catch (e) {
      problems.push(`${v.name} ${s.name}: ${e.message.split('\n')[0]}`);
    }
    await page.close();
  }
  await ctx.close();
  console.log('done', v.name);
}
await browser.close();
console.log(problems.length ? `PROBLEMS:\n${problems.join('\n')}` : 'no problems');
