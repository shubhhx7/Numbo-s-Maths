import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/data/levels';
import { buildLevel, ROWS } from '../../src/systems/LevelBuilder';
import { validateLevel } from '../../src/systems/LevelValidator';
import { MathEngine } from '../../src/systems/MathEngine';
import type { LevelLayout } from '../../src/types/level';

function ascii(layout: LevelLayout): string {
  const grid = layout.tiles.map((row) => row.slice());
  for (const ch of layout.challenges) {
    if (ch.gate) for (let r = ch.gate.topR; r <= ch.gate.bottomR; r++) grid[r][ch.gate.c] = 'G';
    ch.slots.forEach((s) => (grid[s.r][s.c] = '?'));
    ch.countCoins?.forEach((s) => (grid[s.r][s.c] = 'o'));
    ch.doors?.forEach((s) => (grid[s.r][s.c] = 'D'));
  }
  for (const e of layout.entities) if (e.type === 'coin') grid[e.r][e.c] = '$';
  grid[layout.playerStart.r][layout.playerStart.c] = 'P';
  grid[layout.goal.r][layout.goal.c] = '*';
  return grid.map((r) => r.join('')).join('\n');
}

describe('Levels', () => {
  it('has five levels with sequential ids and distinct themes', () => {
    expect(LEVELS.map((l) => l.id)).toEqual([1, 2, 3, 4, 5]);
    expect(new Set(LEVELS.map((l) => l.theme)).size).toBe(5);
  });

  for (const def of LEVELS) {
    describe(def.name, () => {
      const layout = buildLevel(def);

      it('builds a sensible grid', () => {
        expect(layout.rows).toBe(ROWS);
        expect(layout.cols).toBeGreaterThan(120);
        expect(layout.cols).toBeLessThan(320);
        expect(layout.checkpoints.length).toBeGreaterThanOrEqual(2);
        expect(layout.entities.filter((e) => e.type === 'checkpoint').length).toBeGreaterThanOrEqual(1);
        expect(layout.entities.filter((e) => e.type === 'star')).toHaveLength(1);
      });

      it('has the expected number of maths challenges', () => {
        const n = layout.challenges.length;
        expect(n).toBeGreaterThanOrEqual(def.id === 1 ? 4 : 5);
        expect(n).toBeLessThanOrEqual(6);
      });

      it('every challenge, coin and the goal is physically reachable (no softlocks)', () => {
        const report = validateLevel(layout);
        if (!report.ok) console.log(`\n${def.name}\n${ascii(layout)}\n`, report);
        expect(report.problems).toEqual([]);
        expect(report.unreachableCoins).toEqual([]);
      });

      it('generates valid questions for every challenge', () => {
        for (let seed = 1; seed <= 50; seed++) {
          const engine = new MathEngine(seed);
          for (const ch of layout.challenges) {
            const specs = ch.def.kind === 'guardian' ? ch.def.questions : [ch.def.question];
            for (const spec of specs) {
              const q = engine.generate(spec, { useFixed: seed === 1 });
              expect(MathEngine.validate(q)).toEqual([]);
              if (ch.def.kind !== 'counting' && ch.def.kind !== 'order') {
                const slots = ch.def.kind === 'paths' ? ch.doors!.length : ch.slots.length;
                expect(q.options.length, `${ch.id} options vs slots`).toBe(slots);
              }
              if (ch.def.kind === 'order') expect(q.options.length).toBe(ch.slots.length);
              if (ch.def.kind === 'counting') expect(q.answer as number).toBeLessThan(ch.countCoins!.length);
              if (ch.def.kind === 'bridge') expect(q.sequence).toHaveLength(ch.planks!.length);
            }
          }
        }
      });

      it('keeps enemies out of challenge arenas', () => {
        for (const e of layout.entities) {
          if (e.type !== 'enemy') continue;
          for (const ch of layout.challenges) expect(e.maxC < ch.c0 || e.minC > ch.c1, `${e.id} in ${ch.id}`).toBe(true);
        }
      });
    });
  }

  it('validator rejects impossible geometry (negative checks)', () => {
    // A 6-tile water gap right after the start cannot be jumped.
    const wide = buildLevel(LEVELS[0]);
    for (let c = 8; c < 14; c++) for (let r = 0; r < ROWS; r++) wide.tiles[r][c] = '.';
    expect(validateLevel(wide).ok).toBe(false);
    // Raising the answer blocks out of reach is detected.
    const high = buildLevel(LEVELS[1]);
    high.challenges[0].slots = high.challenges[0].slots.map((s) => ({ ...s, r: s.r - 3 }));
    expect(validateLevel(high).problems.some((p) => p.includes('cannot be hit'))).toBe(true);
    // A wall taller than a jump blocks the path.
    const wall = buildLevel(LEVELS[2]);
    const g = wall.playerStart.r + 1;
    for (let r = g - 4; r < g; r++) wall.tiles[r][wall.playerStart.c + 3] = '#';
    expect(validateLevel(wall).ok).toBe(false);
  });

  it('prints a readable map (debug)', () => {
    const text = ascii(buildLevel(LEVELS[0]));
    expect(text.split('\n')).toHaveLength(ROWS);
    if (process.env.PRINT_MAPS) console.log(text);
  });

  it('uses the specification examples on first play', () => {
    const engine = new MathEngine(9);
    const find = (levelId: number, kind: string) => buildLevel(LEVELS[levelId - 1]).challenges.find((c) => c.def.kind === kind && 'question' in c.def && c.def.question.fixed)!;
    const add = find(2, 'blocks');
    const q1 = engine.generate((add.def as unknown as { question: never }).question, { useFixed: true });
    expect(q1.prompt).toBe('12 + 5 = ?');
    expect(q1.options).toEqual([15, 17, 19]);
    const bridge = find(5, 'bridge');
    expect(engine.generate((bridge.def as unknown as { question: never }).question, { useFixed: true }).prompt).toBe('2, 4, ?, 8, 10');
    const path = find(4, 'paths');
    expect(engine.generate((path.def as unknown as { question: never }).question, { useFixed: true }).answer).toBe(42);
    const sw = find(3, 'switches');
    expect(engine.generate((sw.def as unknown as { question: never }).question, { useFixed: true }).answer).toBe(12);
  });
});
