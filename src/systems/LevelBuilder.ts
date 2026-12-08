import { Random, hashSeed } from '../utils/Random';
import type { Cell, ChallengeDef, ChallengeLayout, LayoutEntity, LevelDef, LevelLayout, Segment, ThemeId } from '../types/level';

/**
 * Turns a JSON list of segments into a tile grid + entity list.
 * Every segment's geometry is designed inside the player's jump envelope
 * (max 3 tiles up, 4 tiles across) and verified by LevelValidator.
 */

export const ROWS = 12;
export const DEFAULT_GROUND = 9;
export const MIN_GROUND = 6;
export const MAX_GROUND = 10;
export const WATER_ROW = 10;

// SunnyLand props ('sl:<frame>'), a distinct set per level: forest, seaside, cave, village, tree-tops.
// Array lengths match the previous sets so the seeded level layouts stay identical.
const DECOR_BY_THEME: Record<ThemeId, { big: string[]; small: string[] }> = {
  forest: { big: ['sl:prop_tree', 'sl:prop_pine', 'sl:prop_pine', 'sl:prop_tree'], small: ['sl:prop_bush', 'sl:t_tuft_0', 'sl:prop_shrooms', 'sl:prop_shrooms', 'sl:prop_bush', 'sl:prop_rock'] },
  valley: { big: ['sl:prop_palm', 'sl:prop_palm', 'sl:prop_tree'], small: ['sl:prop_bush', 'sl:t_tuft_1', 'sl:prop_bush', 'sl:prop_rock', 'sl:prop_rock'] },
  cave: { big: [], small: ['sl:prop_rock', 'sl:prop_shrooms', 'sl:prop_shrooms', 'sl:prop_rock_1'] },
  kingdom: { big: ['sl:prop_house', 'sl:prop_wooden_house', 'sl:prop_tree', 'sl:prop_straw_house', 'sl:prop_plant_house'], small: ['sl:prop_bush', 'sl:prop_bush', 'sl:t_tuft_0', 'sl:prop_crate', 'sl:prop_shrooms'] },
  castle: { big: ['sl:prop_tree_house', 'sl:prop_pine', 'sl:prop_rock_2'], small: ['sl:prop_rock', 'sl:prop_rock', 'sl:prop_big_crate', 'sl:prop_bush'] },
};

class Grid {
  cols: string[][] = [];
  push(groundRow: number | null, water = false): number {
    const col = Array.from({ length: ROWS }, () => '.');
    if (groundRow !== null) for (let r = groundRow; r < ROWS; r++) col[r] = '#';
    else if (water) { col[WATER_ROW] = 'w'; for (let r = WATER_ROW + 1; r < ROWS; r++) col[r] = 'W'; }
    this.cols.push(col);
    return this.cols.length - 1;
  }
  set(c: number, r: number, ch: string): void {
    if (c >= 0 && c < this.cols.length && r >= 0 && r < ROWS) this.cols[c][r] = ch;
  }
  get(c: number, r: number): string {
    return this.cols[c]?.[r] ?? '.';
  }
  get length(): number {
    return this.cols.length;
  }
}

export function buildLevel(def: LevelDef): LevelLayout {
  const grid = new Grid();
  const rng = new Random(hashSeed(def.slug));
  const entities: LayoutEntity[] = [];
  const challenges: ChallengeLayout[] = [];
  const checkpoints: Cell[] = [];
  let g = DEFAULT_GROUND;
  let playerStart: Cell = { c: 2, r: g - 1 };
  let goal: Cell = { c: 0, r: g - 2 };
  let uid = 0;
  const id = (p: string) => `${def.id}-${p}${uid++}`;
  const decorTheme = DECOR_BY_THEME[def.theme];

  const flat = (len: number): number => {
    const c0 = grid.length;
    for (let i = 0; i < len; i++) grid.push(g);
    return c0;
  };
  const coinArc = (c0: number, n: number, baseRow: number) => {
    for (let i = 0; i < n; i++) {
      const lift = n > 2 && i > 0 && i < n - 1 ? 1 : 0;
      entities.push({ type: 'coin', id: id('coin'), c: c0 + i, r: baseRow - lift });
    }
  };
  const decorate = (c0: number, len: number, density = 0.35) => {
    for (let c = c0; c < c0 + len; c++) {
      if (grid.get(c, g) !== '#' || grid.get(c, g - 1) !== '.') continue;
      if (decorTheme.big.length && rng.chance(density * 0.35)) {
        entities.push({ type: 'decor', key: rng.pick(decorTheme.big), c, r: g, back: true, scale: 0.8 + rng.next() * 0.3 });
      } else if (rng.chance(density)) {
        entities.push({ type: 'decor', key: rng.pick(decorTheme.small), c, r: g, back: rng.chance(0.5) });
      }
    }
  };

  for (const seg of def.segments) {
    buildSegment(seg);
  }

  function buildSegment(seg: Segment): void {
    switch (seg.t) {
      case 'start': {
        const c0 = flat(6);
        playerStart = { c: c0 + 1, r: g - 1 };
        if (seg.sign) entities.push({ type: 'sign', id: id('sign'), c: c0 + 4, r: g - 1, text: seg.sign });
        entities.push({ type: 'decor', key: decorTheme.big[0] ?? 'sl:prop_rock', c: c0, r: g, back: true });
        checkpoints.push({ c: c0 + 1, r: g - 1 });
        break;
      }
      case 'flat': {
        const len = Math.max(3, seg.len);
        const c0 = flat(len);
        if (seg.sign) entities.push({ type: 'sign', id: id('sign'), c: c0 + 1, r: g - 1, text: seg.sign });
        if (seg.coins) coinArc(c0 + Math.max(1, Math.floor((len - seg.coins) / 2)), Math.min(seg.coins, len - 1), g - 2);
        if (seg.heart) entities.push({ type: 'heart', id: id('heart'), c: c0 + Math.floor(len / 2), r: g - 3 });
        if (seg.enemy) {
          const flyer = seg.enemy === 'bee' || seg.enemy === 'fly';
          entities.push({ type: 'enemy', id: id('enemy'), enemy: seg.enemy, c: c0 + Math.floor(len * 0.6), r: flyer ? g - 3 : g - 1, minC: c0 + 1, maxC: c0 + len - 2 });
        }
        decorate(c0 + (seg.sign ? 2 : 0), len - (seg.sign ? 2 : 0));
        break;
      }
      case 'gap': {
        const w = Math.max(1, Math.min(3, seg.width));
        const c0 = grid.length;
        for (let i = 0; i < w; i++) grid.push(null, true);
        if (seg.coins) coinArc(c0, w, g - 3);
        flat(1);
        break;
      }
      case 'step': {
        const dh = Math.max(-2, Math.min(2, seg.dh));
        g = Math.max(MIN_GROUND, Math.min(MAX_GROUND, g - dh));
        break;
      }
      case 'stairs': {
        for (let i = 0; i < seg.steps; i++) {
          g = Math.max(MIN_GROUND, Math.min(MAX_GROUND, g + (seg.dir === 'up' ? -1 : 1)));
          const c0 = flat(2);
          if (seg.coins) entities.push({ type: 'coin', id: id('coin'), c: c0 + 1, r: g - 2 });
        }
        flat(1);
        break;
      }
      case 'platforms': {
        const c0 = grid.length;
        for (let i = 0; i < seg.count; i++) {
          grid.push(null, true);
          grid.push(null, true);
          const p = g - 2 - (i % 2);
          const a = grid.push(null, true);
          const b = grid.push(null, true);
          grid.set(a, p, '=');
          grid.set(b, p, '=');
          if (seg.coins) { entities.push({ type: 'coin', id: id('coin'), c: a, r: p - 1 }); entities.push({ type: 'coin', id: id('coin'), c: b, r: p - 1 }); }
        }
        grid.push(null, true);
        grid.push(null, true);
        if (seg.enemy) entities.push({ type: 'enemy', id: id('enemy'), enemy: seg.enemy, c: c0 + 3, r: g - 5, minC: c0 + 1, maxC: grid.length - 2 });
        flat(2);
        break;
      }
      case 'moving': {
        const axis = seg.axis ?? 'x';
        if (axis === 'x') {
          const w = Math.max(5, Math.min(8, seg.width ?? 6));
          const c0 = grid.length;
          for (let i = 0; i < w; i++) grid.push(null, true);
          entities.push({ type: 'moving', id: id('mov'), axis: 'x', c: c0, r: g, width: 2, fromC: c0, toC: c0 + w - 2, fromR: g, toR: g });
          entities.push({ type: 'coin', id: id('coin'), c: c0 + Math.floor(w / 2), r: g - 2 });
          flat(2);
        } else {
          const rise = Math.max(4, Math.min(5, seg.rise ?? 4));
          const target = Math.max(MIN_GROUND - 1, g - rise);
          const c0 = grid.length;
          grid.push(null, true);
          grid.push(null, true);
          entities.push({ type: 'moving', id: id('mov'), axis: 'y', c: c0, r: g, width: 2, fromC: c0, toC: c0, fromR: g, toR: target });
          g = target;
          const c1 = flat(3);
          entities.push({ type: 'coin', id: id('coin'), c: c1 + 1, r: g - 2 });
        }
        break;
      }
      case 'pillars': {
        for (let i = 0; i < seg.count; i++) {
          grid.push(null, true);
          grid.push(null, true);
          const top = g - (i % 2 === 0 ? 1 : 0);
          const c = grid.push(top);
          if (seg.coins) entities.push({ type: 'coin', id: id('coin'), c, r: top - 2 });
        }
        grid.push(null, true);
        grid.push(null, true);
        flat(2);
        break;
      }
      case 'spring': {
        const c0 = flat(7);
        entities.push({ type: 'spring', id: id('spring'), c: c0 + 2, r: g - 1 });
        const ledge = g - 6;
        for (let c = c0 + 3; c <= c0 + 5; c++) grid.set(c, ledge, '=');
        const n = seg.coins ?? 3;
        for (let i = 0; i < n; i++) entities.push({ type: 'coin', id: id('coin'), c: c0 + 3 + (i % 3), r: ledge - 1 - Math.floor(i / 3) });
        entities.push({ type: 'sign', id: id('sign'), c: c0 + 1, r: g - 1, text: 'Bounce on the spring!' });
        break;
      }
      case 'bonus': {
        const c0 = flat(10);
        for (let c = c0 + 2; c <= c0 + 3; c++) grid.set(c, g - 3, '=');
        entities.push({ type: 'key', id: id('key'), c: c0 + 2, r: g - 4 });
        entities.push({ type: 'lock', id: id('lock'), c: c0 + 7, r: g - 1, gems: 3 });
        decorate(c0 + 8, 2);
        break;
      }
      case 'checkpoint': {
        const c0 = flat(3);
        entities.push({ type: 'checkpoint', id: id('cp'), c: c0 + 1, r: g - 1 });
        checkpoints.push({ c: c0 + 1, r: g - 1 });
        break;
      }
      case 'challenge': {
        challenges.push(buildChallenge(seg.c, challenges.length));
        break;
      }
      case 'goal': {
        const c0 = flat(12);
        goal = { c: c0 + 6, r: g - 2 };
        entities.push({ type: 'star', id: id('star'), c: goal.c, r: goal.r });
        entities.push({ type: 'decor', key: def.theme === 'castle' ? 'sl:prop_tree_house' : 'sl:prop_house', c: c0 + 9, r: g, back: true, scale: 1.4 });
        decorate(c0, 4, 0.5);
        break;
      }
    }
  }

  function buildChallenge(def: ChallengeDef, index: number): ChallengeLayout {
    const cid = `${defId()}-c${index + 1}`;
    const base = (c0: number, c1: number): ChallengeLayout => ({ id: cid, index, def, c0, c1, ground: g, respawn: { c: c0 + 1, r: g - 1 }, slots: [], signCell: { c: c0 + 1, r: g - 1 } });
    const fullGate = (c: number) => ({ c, topR: 0, bottomR: g - 1 });
    switch (def.kind) {
      case 'counting': {
        const c0 = flat(20);
        const L = base(c0, c0 + 19);
        for (const [a, b] of [[4, 6], [10, 12]]) for (let c = c0 + a; c <= c0 + b; c++) grid.set(c, g - 3, '=');
        const candidates: Cell[] = [
          { c: c0 + 2, r: g - 1 }, { c: c0 + 4, r: g - 4 }, { c: c0 + 8, r: g - 1 }, { c: c0 + 11, r: g - 4 }, { c: c0 + 14, r: g - 1 },
          { c: c0 + 5, r: g - 4 }, { c: c0 + 9, r: g - 1 }, { c: c0 + 12, r: g - 4 }, { c: c0 + 3, r: g - 1 }, { c: c0 + 6, r: g - 4 },
          { c: c0 + 15, r: g - 1 }, { c: c0 + 10, r: g - 4 }, { c: c0 + 7, r: g - 2 }, { c: c0 + 13, r: g - 2 },
        ];
        const target = Math.max(def.question.fixed?.a ?? def.question.max ?? 8, 1);
        const total = Math.min(candidates.length, target + Math.max(2, def.extra ?? 3));
        L.countCoins = candidates.slice(0, total).sort((a, b) => a.c - b.c || a.r - b.r);
        L.putBack = { c: c0 + 16, r: g - 4 };
        L.gate = fullGate(c0 + 18);
        return L;
      }
      case 'blocks':
      case 'order': {
        const n = Math.max(2, Math.min(4, def.question.optionCount ?? (def.question.kind.startsWith('compare') ? 2 : 3)));
        const len = 4 + 3 * n + 3;
        const c0 = flat(len);
        const L = base(c0, c0 + len - 1);
        for (let i = 0; i < n; i++) L.slots.push({ c: c0 + 4 + 3 * i, r: g - 4 });
        L.gate = fullGate(c0 + len - 2);
        return L;
      }
      case 'switches': {
        const n = Math.max(2, Math.min(4, def.question.optionCount ?? 3));
        const len = 4 + 3 * n + 3;
        const c0 = flat(len);
        const L = base(c0, c0 + len - 1);
        for (let i = 0; i < n; i++) L.slots.push({ c: c0 + 4 + 3 * i, r: g - 1 });
        L.gate = fullGate(c0 + len - 2);
        return L;
      }
      case 'paths': {
        const c0 = flat(17);
        const L = base(c0, c0 + 16);
        for (let c = c0 + 3; c <= c0 + 4; c++) grid.set(c, g - 2, '=');
        for (let c = c0 + 6; c <= c0 + 11; c++) grid.set(c, g - 4, '#');
        for (let r = 0; r < g; r++) grid.set(c0 + 12, r, '#');
        L.doors = [{ c: c0 + 11, r: g - 5 }, { c: c0 + 11, r: g - 1 }];
        L.exit = { c: c0 + 14, r: g - 1 };
        return L;
      }
      case 'bridge': {
        const c0 = flat(12);
        const L = base(c0, c0 + 25);
        for (let i = 0; i < 3; i++) L.slots.push({ c: c0 + 3 + 3 * i, r: g - 4 });
        L.gapC0 = grid.length;
        L.planks = [];
        for (let i = 0; i < 5; i++) {
          const a = grid.push(null, true);
          grid.push(null, true);
          L.planks.push({ c: a, r: g });
        }
        L.gapC1 = grid.length - 1;
        flat(4);
        return L;
      }
      case 'guardian': {
        const c0 = flat(20);
        const L = base(c0, c0 + 19);
        for (let i = 0; i < 3; i++) L.slots.push({ c: c0 + 4 + 3 * i, r: g - 4 });
        L.guardian = { c: c0 + 14, r: g - 1 };
        L.gate = fullGate(c0 + 18);
        return L;
      }
    }
  }

  function defId(): number {
    return def.id;
  }

  // Close the level with a wall so nobody walks off the end.
  const end = grid.push(g - 6 > 0 ? g - 6 : 1);
  void end;

  const cols = grid.length;
  const tiles: string[][] = Array.from({ length: ROWS }, (_, r) => Array.from({ length: cols }, (_, c) => grid.get(c, r)));
  return { def, cols, rows: ROWS, tiles, playerStart, goal, entities, challenges, checkpoints };
}

export function cellToPx(c: number, r: number, tile = 64): { x: number; y: number } {
  return { x: c * tile + tile / 2, y: r * tile + tile / 2 };
}
