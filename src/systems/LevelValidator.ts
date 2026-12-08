import type { Cell, ChallengeLayout, LevelLayout } from '../types/level';

/**
 * Conservative reachability model of Numbo's movement (in tiles):
 *  - jump: up to 3 tiles up with <= 2 across, 2 up with <= 3 across, 1 up / level / down with <= 4 across
 *  - one-way platforms can be jumped through from below
 *  - springs launch up to 7 tiles
 *  - moving platforms are treated as standable along their whole path
 * Physics constants in GameConfig give 3.45 tiles of jump height and ~4.8 tiles of air distance,
 * so the model is stricter than the real game.
 */

export interface ValidationReport {
  ok: boolean;
  problems: string[];
  unreachableCoins: string[];
}

type Grid = string[][];

const MAX_DX: Record<number, number> = { 3: 2, 2: 3, 1: 4, 0: 4 };

function solid(t: Grid, c: number, r: number): boolean {
  if (r < 0) return false;
  if (c < 0 || c >= t[0].length) return true;
  return t[r]?.[c] === '#' || t[r]?.[c] === 'G';
}

function standable(t: Grid, extra: Set<string>, c: number, r: number): boolean {
  if (c < 0 || c >= t[0].length || r < 1 || r >= t.length) return false;
  const support = t[r][c] === '#' || t[r][c] === '=' || t[r][c] === 'G' || extra.has(`${c},${r}`);
  return support && !solid(t, c, r - 1);
}

/** Is the straight horizontal passage between two columns free at the player's body row? */
function passable(t: Grid, c1: number, c2: number, bodyRow: number): boolean {
  const step = c2 > c1 ? 1 : -1;
  for (let c = c1 + step; c !== c2; c += step) if (solid(t, c, bodyRow)) return false;
  return !solid(t, c2, bodyRow);
}

export function reachableFrom(t: Grid, extra: Set<string>, springs: Set<string>, starts: Cell[], visited = new Set<string>()): Set<string> {
  const queue: Cell[] = [];
  for (const s of starts) {
    const k = `${s.c},${s.r}`;
    if (!visited.has(k)) { visited.add(k); queue.push(s); }
  }
  const cols = t[0].length;
  while (queue.length) {
    const { c, r } = queue.shift()!;
    const spring = springs.has(`${c},${r}`);
    const maxUp = spring ? 7 : 3;
    for (let dy = -maxUp; dy <= 8; dy++) {
      const r2 = r + dy; // dy < 0 means upwards
      const up = -dy;
      const maxDx = spring ? 3 : up >= 0 ? MAX_DX[Math.min(up, 3)] ?? 2 : 4 + Math.min(2, -up);
      if (up > maxUp) continue;
      for (let dx = -maxDx; dx <= maxDx; dx++) {
        const c2 = c + dx;
        if (c2 < 0 || c2 >= cols) continue;
        const k = `${c2},${r2}`;
        if (visited.has(k) || !standable(t, extra, c2, r2)) continue;
        // Body must be able to travel: check the higher of the two body rows for walls.
        const bodyRow = Math.min(r, r2) - 1;
        if (dx !== 0 && !passable(t, c, c2, bodyRow)) continue;
        // Can't jump up through solid ceilings directly above.
        if (up > 0 && solid(t, c, r - 2) && dx === 0) continue;
        visited.add(k);
        queue.push({ c: c2, r: r2 });
      }
    }
  }
  return visited;
}

function canHitBlock(reach: Set<string>, block: Cell): boolean {
  for (let dc = -1; dc <= 1; dc++) {
    for (let gap = 2; gap <= 5; gap++) if (reach.has(`${block.c + dc},${block.r + gap}`)) return true;
  }
  return false;
}

function canTouch(reach: Set<string>, cell: Cell): boolean {
  // Standing on the row below the item (item at body height) or jumping up to it.
  for (let dc = -1; dc <= 1; dc++) for (let below = 1; below <= 4; below++) if (reach.has(`${cell.c + dc},${cell.r + below}`)) return true;
  return false;
}

function canStandAt(reach: Set<string>, cell: Cell): boolean {
  return reach.has(`${cell.c},${cell.r + 1}`);
}

export function validateLevel(layout: LevelLayout): ValidationReport {
  const problems: string[] = [];
  const t: Grid = layout.tiles.map((row) => row.slice());
  const extra = new Set<string>();
  const springs = new Set<string>();

  // Close every gate initially.
  for (const ch of layout.challenges) if (ch.gate) for (let r = ch.gate.topR; r <= ch.gate.bottomR; r++) t[r][ch.gate.c] = 'G';

  for (const e of layout.entities) {
    if (e.type === 'moving') {
      if (e.axis === 'x') for (let c = e.fromC; c <= e.toC + e.width - 1; c++) extra.add(`${c},${e.r}`);
      else for (let r = Math.min(e.fromR, e.toR); r <= Math.max(e.fromR, e.toR); r++) for (let c = e.c; c < e.c + e.width; c++) extra.add(`${c},${r}`);
    }
    if (e.type === 'spring') springs.add(`${e.c},${e.r + 1}`);
  }

  const start = { c: layout.playerStart.c, r: layout.playerStart.r + 1 };
  if (!standable(t, extra, start.c, start.r)) problems.push('player start is not on solid ground');
  let reach = reachableFrom(t, extra, springs, [start]);

  const sorted = layout.challenges.slice().sort((a, b) => a.c0 - b.c0);
  for (const ch of sorted) {
    const missing = checkChallenge(ch, reach);
    if (missing.length) problems.push(...missing.map((m) => `${ch.id} (${ch.def.kind}): ${m}`));
    // Solve: open gate / build bridge / teleport through doors.
    const seeds: Cell[] = [];
    if (ch.gate) {
      for (let r = ch.gate.topR; r <= ch.gate.bottomR; r++) t[r][ch.gate.c] = '.';
    }
    if (ch.planks) for (const p of ch.planks) { extra.add(`${p.c},${p.r}`); extra.add(`${p.c + 1},${p.r}`); }
    if (ch.exit) seeds.push({ c: ch.exit.c, r: ch.exit.r + 1 });
    seeds.push(...[...reach].map((k) => { const [c, r] = k.split(',').map(Number); return { c, r }; }));
    reach = reachableFrom(t, extra, springs, seeds, new Set());
  }

  if (!canTouch(reach, layout.goal)) problems.push('goal star is not reachable');

  const unreachableCoins: string[] = [];
  for (const e of layout.entities) {
    if ((e.type === 'coin' || e.type === 'heart' || e.type === 'key') && !canTouch(reach, e)) unreachableCoins.push(`${e.type}@${e.c},${e.r}`);
    if (e.type === 'checkpoint' && !canStandAt(reach, e)) problems.push(`checkpoint ${e.id} unreachable`);
    if (e.type === 'lock' && !canStandAt(reach, { c: e.c - 1, r: e.r })) problems.push(`lock ${e.id} unreachable`);
  }
  return { ok: problems.length === 0 && unreachableCoins.length === 0, problems, unreachableCoins };
}

function checkChallenge(ch: ChallengeLayout, reach: Set<string>): string[] {
  const out: string[] = [];
  switch (ch.def.kind) {
    case 'blocks':
    case 'order':
    case 'guardian':
    case 'bridge':
      ch.slots.forEach((s, i) => { if (!canHitBlock(reach, s)) out.push(`block ${i} cannot be hit`); });
      break;
    case 'switches':
      ch.slots.forEach((s, i) => { if (!canStandAt(reach, s)) out.push(`switch ${i} cannot be reached`); });
      break;
    case 'paths':
      (ch.doors ?? []).forEach((d, i) => { if (!canStandAt(reach, d)) out.push(`door ${i} cannot be reached`); });
      break;
    case 'counting':
      (ch.countCoins ?? []).forEach((c, i) => { if (!canTouch(reach, c)) out.push(`count coin ${i} unreachable`); });
      if (ch.putBack && !canHitBlock(reach, ch.putBack)) out.push('put-back block cannot be hit');
      if (ch.gate && !canStandAt(reach, { c: ch.gate.c - 1, r: ch.ground - 1 })) out.push('gate check zone unreachable');
      break;
  }
  if (!canStandAt(reach, ch.respawn)) out.push('respawn point unreachable');
  return out;
}
