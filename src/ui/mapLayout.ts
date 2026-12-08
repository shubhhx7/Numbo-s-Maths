/**
 * World map layout: pure maths, no Phaser, so it can be unit-tested for every screen size.
 *
 * Five columns across the safe area. Odd levels (1, 3, 5) stand on hill tops, even levels (2, 4)
 * down in the meadow, so the trail winds up and down. Each column stacks, from the top:
 * landmark (standing on the ground) -> name plate -> level marker (sitting on the trail).
 * Nothing of a column is below its marker, so the trail can run underneath freely.
 */

export interface MapBox { x: number; y: number; w: number; h: number }

export interface MapLayoutInput {
  /** Safe area: left / right edges, the bottom edge, and the bottom of the header band. */
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Full screen width (the trail starts at the screen edge). */
  screenW: number;
  /** Area kept free at the bottom (the Celebrate button), if shown. */
  reserve?: MapBox | null;
  /** Level marker diameter, name plate size, gaps and trail half-width (game px). */
  nodeD: number;
  labelW: number;
  labelH: number;
  gap: number;
  pathR: number;
  /** Landmark sizes (game px) for each level, in order. */
  landmarks: { w: number; h: number }[];
  /** Numbo's size (game px). */
  fox: { w: number; h: number };
}

export interface MapNodeLayout {
  x: number;
  y: number;
  high: boolean;
  marker: MapBox;
  label: MapBox;
  /** Landmark box; its bottom edge is the ground line the landmark stands on. */
  landmark: MapBox;
  /** Where Numbo stands next to this level: feet position and facing. */
  fox: { x: number; y: number; flip: boolean; box: MapBox };
}

export interface PathPoint { x: number; y: number; seg: number }

export interface MapLayout {
  nodes: MapNodeLayout[];
  /** Trail samples, about every 4 px; seg -1 is the lead-in, seg i joins level i+1 to level i+2. */
  path: PathPoint[];
  /** Top of the meadow (sky above). */
  horizon: number;
  amplitude: number;
  /** Anything that overlaps or does not fit (empty when the layout is clean). */
  issues: string[];
}

const PAD = 10;

export function overlaps(a: MapBox, b: MapBox, inset = 0): boolean {
  return a.x + inset < b.x + b.w - inset && b.x + inset < a.x + a.w - inset && a.y + inset < b.y + b.h - inset && b.y + inset < a.y + a.h - inset;
}

function cubic(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

function sampleCubic(out: PathPoint[], a: [number, number], b: [number, number], c: [number, number], d: [number, number], seg: number): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1]) + Math.hypot(d[0] - c[0], d[1] - c[1]);
  const n = Math.max(8, Math.ceil(len / 4));
  for (let i = out.length && out[out.length - 1].seg !== seg ? 1 : 0; i <= n; i++) {
    const t = i / n;
    out.push({ x: cubic(a[0], b[0], c[0], d[0], t), y: cubic(a[1], b[1], c[1], d[1], t), seg });
  }
}

function layoutAt(inp: MapLayoutInput, rise?: number): MapLayout & { maxRise: number; minRise: number } {
  const { left, right, top, bottom, nodeD: D, labelW, labelH, gap, pathR } = inp;
  const span = right - left;
  const count = inp.landmarks.length;
  const xs = inp.landmarks.map((_, i) => Math.round(left + span * ((i + 0.5) / count)));
  const high = (i: number) => i % 2 === 0;
  const above = (i: number) => D / 2 + gap + labelH + gap + inp.landmarks[i].h;

  // Lowest the meadow levels can go: their markers above the bottom edge, and the trail (which
  // runs level with them) clear of the Celebrate button.
  let yLow = bottom - D / 2 - PAD;
  if (inp.reserve) yLow = Math.min(yLow, inp.reserve.y - pathR - PAD);
  let yHighMin = top + PAD;
  for (let i = 0; i < count; i++) if (high(i)) yHighMin = Math.max(yHighMin, top + PAD + above(i));
  const avail = yLow - yHighMin;
  const issues: string[] = [];
  const minA = Math.max(60, D * 0.75);
  if (avail < minA) issues.push(`tight: ${Math.round(avail)} px of rise between hill and meadow levels`);
  const maxA = Math.max(minA, Math.min(240, (bottom - top) * 0.34));
  const A = rise ?? Math.max(Math.min(avail, maxA), Math.min(minA, avail));
  // Spare height goes half above (more sky) and half below (more meadow).
  const yHigh = Math.round(yHighMin + Math.max(0, avail - A) * 0.5);
  yLow = yHigh + Math.round(A);

  const nodes: MapNodeLayout[] = xs.map((x, i) => {
    const y = high(i) ? yHigh : yLow;
    const marker = { x: x - D / 2, y: y - D / 2, w: D, h: D };
    const label = { x: x - labelW / 2, y: y - D / 2 - gap - labelH, w: labelW, h: labelH };
    const lm = inp.landmarks[i];
    const landmark = { x: x - lm.w / 2, y: label.y - gap - lm.h, w: lm.w, h: lm.h };
    // Numbo stands beside the marker: on the right, or on the left when the right is taken
    // (screen edge, Celebrate button).
    const footY = y + D / 2 - 2;
    const at = (side: 1 | -1) => {
      const fx = x + side * (D / 2 + 8 + inp.fox.w / 2);
      return { x: fx, box: { x: fx - inp.fox.w / 2, y: footY - inp.fox.h, w: inp.fox.w, h: inp.fox.h } };
    };
    const fits = (b: MapBox) => b.x >= left && b.x + b.w <= right && !(inp.reserve && overlaps(b, inp.reserve));
    const flip = !fits(at(1).box) && fits(at(-1).box);
    const { x: foxX, box } = at(flip ? -1 : 1);
    return { x, y, high: high(i), marker, label, landmark, fox: { x: foxX, y: footY, flip, box } };
  });

  // Trail: leaves every marker sideways. Near a meadow level it stays level for a long way (under
  // that level's name plate); near a hill level it turns quickly and climbs the hill.
  const path: PathPoint[] = [];
  const handle = (i: number, dx: number) => (high(i) ? 0.12 : 0.78) * dx;
  const n0 = nodes[0];
  const d0 = n0.x;
  sampleCubic(path, [0, yLow], [d0 * 0.55, yLow], [n0.x - d0 * 0.25, n0.y], [n0.x, n0.y], -1);
  for (let i = 0; i < count - 1; i++) {
    const a = nodes[i], b = nodes[i + 1];
    const dx = b.x - a.x;
    sampleCubic(path, [a.x, a.y], [a.x + handle(i, dx), a.y], [b.x - handle(i + 1, dx), b.y], [b.x, b.y], i);
  }

  // --- Checks ------------------------------------------------------------------------------
  const name = (i: number) => `level ${i + 1}`;
  const inflate = (b: MapBox, r: number): MapBox => ({ x: b.x - r, y: b.y - r, w: b.w + r * 2, h: b.h + r * 2 });
  const solid: [string, MapBox][] = [];
  nodes.forEach((n, i) => {
    solid.push([`${name(i)} marker`, n.marker], [`${name(i)} name`, n.label], [`${name(i)} landmark`, n.landmark]);
    if (n.label.x < left - 1 || n.label.x + n.label.w > right + 1) issues.push(`${name(i)} name off screen`);
    if (n.landmark.y < top) issues.push(`${name(i)} landmark under the header`);
    if (n.landmark.x < 0 || n.landmark.x + n.landmark.w > inp.screenW) issues.push(`${name(i)} landmark off screen`);
    if (n.marker.y + n.marker.h > bottom) issues.push(`${name(i)} marker below the screen`);
  });
  for (let i = 0; i < solid.length; i++) {
    for (let j = i + 1; j < solid.length; j++) {
      const [na, a] = solid[i], [nb, b] = solid[j];
      // A level's own parts touch by design (landmark above plate above marker).
      if (na.split(' ').slice(0, 2).join(' ') === nb.split(' ').slice(0, 2).join(' ')) continue;
      if (overlaps(a, b, 4)) issues.push(`${na} overlaps ${nb}`);
    }
    if (inp.reserve && overlaps(solid[i][1], inp.reserve)) issues.push(`${solid[i][0]} overlaps the Celebrate button`);
  }
  // The trail may not run under any name plate or landmark, nor under the Celebrate button.
  const hit = new Set<string>();
  for (const p of path) {
    const dot = { x: p.x - pathR, y: p.y - pathR, w: pathR * 2, h: pathR * 2 };
    nodes.forEach((n, i) => {
      if (overlaps(dot, inflate(n.label, 2))) hit.add(`trail under ${name(i)} name`);
      if (overlaps(dot, n.landmark, 6)) hit.add(`trail under ${name(i)} landmark`);
    });
    if (inp.reserve && overlaps(dot, inp.reserve)) hit.add('trail under the Celebrate button');
  }
  issues.push(...hit);
  nodes.forEach((n, i) => {
    for (const [nm, b] of solid) if (overlaps(n.fox.box, b, 2)) issues.push(`Numbo at ${name(i)} overlaps ${nm}`);
    if (inp.reserve && overlaps(n.fox.box, inp.reserve)) issues.push(`Numbo at ${name(i)} overlaps the Celebrate button`);
  });

  const horizon = Math.round(Math.min(...nodes.filter((n) => n.high).map((n) => n.landmark.y + n.landmark.h)) - Math.max(40, D * 0.5));
  return { nodes, path, horizon, amplitude: A, issues, maxRise: Math.max(Math.min(avail, maxA), Math.min(minA, avail)), minRise: Math.min(minA, avail) };
}

/**
 * Lay the map out with the biggest rise between hill and meadow levels whose trail stays clear of
 * every name plate (a steep rise would cut under the plates on narrow columns).
 */
export function layoutMap(inp: MapLayoutInput): MapLayout {
  const first = layoutAt(inp);
  let best: MapLayout = first;
  for (let a = first.maxRise; a >= first.minRise; a -= 8) {
    const lay = a === first.maxRise ? first : layoutAt(inp, a);
    best = lay;
    if (!lay.issues.some((t) => t.startsWith('trail'))) break;
  }
  const { nodes, path, horizon, amplitude, issues } = best;
  return { nodes, path, horizon, amplitude, issues };
}
