import Phaser from 'phaser';
import type { MapBox, MapLayout } from './mapLayout';

/**
 * Pixel art for the world map, drawn in SunnyLand's palette at 1 texel per art pixel and shown at
 * a whole-number scale with nearest filtering (like every SunnyLand sprite): the meadow, the
 * trail, distant hills, and the landmarks the pack has no sprite for (castle, cave, valley).
 */

// SunnyLand palette (sampled from the tileset, props and backgrounds).
const C = {
  grassLight: 0xb4de5b,
  grass: 0x53b339,
  grassShade: 0x45a035,
  grassDark: 0x307047,
  hill: 0x6cc443,
  sand: 0xe0c99f,
  sandShade: 0xbd9066,
  dirt: 0x964b4c,
  outline: 0x693f55,
  rock: 0x684786,
  rockDark: 0x433460,
  rockLight: 0xa169a1,
  rockDeep: 0x322c43,
  cave: 0x1e1a2b,
  roof: 0xbd6549,
  roofDark: 0x6a2d3a,
  window: 0x727e96,
  wood: 0x964b4c,
  water: 0x2fbdff,
  waterLight: 0x8cf7ff,
  farHill: 0x5ba193,
  farHillLight: 0x88d6b0,
  nearHill: 0x7cc6a0,
  white: 0xfff6dc,
  flowerRed: 0xe8505a,
  flowerYellow: 0xffd652,
  flag: 0xc8232f,
} as const;

/** Simple pixel canvas: integer coordinates only, so everything stays crisp. */
class Px {
  readonly data: Uint32Array;
  constructor(readonly w: number, readonly h: number) {
    this.data = new Uint32Array(w * h);
  }
  set(x: number, y: number, c: number): void {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    // ImageData is RGBA in memory: little-endian ABGR as a 32-bit word.
    this.data[y * this.w + x] = 0xff000000 | ((c & 0xff) << 16) | (c & 0xff00) | ((c >> 16) & 0xff);
  }
  get(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.data[y * this.w + x] !== 0;
  }
  rect(x: number, y: number, w: number, h: number, c: number): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  /** Filled ellipse (axis-aligned), optionally only the lower or upper half. */
  ellipse(cx: number, cy: number, rx: number, ry: number, c: number, half: 'all' | 'top' | 'bottom' = 'all'): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      if (half === 'top' && y > cy) continue;
      if (half === 'bottom' && y < cy) continue;
      const t = 1 - ((y - cy) / ry) ** 2;
      if (t < 0) continue;
      const dx = rx * Math.sqrt(t);
      for (let x = Math.round(cx - dx); x <= Math.round(cx + dx); x++) this.set(x, y, c);
    }
  }
  /** One-pixel outline around everything drawn so far (transparent neighbours of filled pixels). */
  outline(c: number): void {
    const add: number[] = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.get(x, y)) continue;
        if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) add.push(x, y);
      }
    }
    for (let i = 0; i < add.length; i += 2) this.set(add[i], add[i + 1], c);
  }
  toTexture(scene: Phaser.Scene, key: string): void {
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const tex = scene.textures.createCanvas(key, this.w, this.h);
    if (!tex) return;
    const img = tex.context.createImageData(this.w, this.h);
    new Uint32Array(img.data.buffer).set(this.data);
    tex.context.putImageData(img, 0, 0);
    tex.refresh();
    tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
}

/** Deterministic hash for scattering texture details. */
function hash(x: number, y: number, seed = 0): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

// ---------------------------------------------------------------------------------------------
// Landmarks the pack has no sprite for. Drawn once per game.
// ---------------------------------------------------------------------------------------------

function drawCastle(): Px {
  const p = new Px(104, 100);
  const wall = (x: number, y: number, w: number, h: number) => {
    p.rect(x, y, w, h, C.sand);
    p.rect(x + w - 3, y, 3, h, C.sandShade); // shaded side
    for (let j = y + 4; j < y + h - 2; j += 6) for (let i = x + ((j / 6) % 2 ? 2 : 5); i < x + w - 4; i += 7) p.rect(i, j, 3, 1, C.sandShade); // bricks
  };
  const battlements = (x: number, y: number, w: number) => {
    for (let i = x; i < x + w; i += 6) p.rect(i, y - 4, 4, 4, C.sand);
  };
  const roof = (cx: number, base: number, half: number, h: number) => {
    for (let j = 0; j < h; j++) {
      const r = Math.round((half * (j + 1)) / h);
      p.rect(cx - r, base - h + j, r * 2, 1, C.roof);
      p.rect(cx, base - h + j, r, 1, C.roofDark);
    }
  };
  const window_ = (x: number, y: number) => { p.rect(x, y + 1, 4, 5, C.window); p.rect(x + 1, y, 2, 1, C.window); p.rect(x, y + 5, 4, 1, C.rockDeep); };
  // Curtain wall with battlements between the towers.
  wall(22, 52, 60, 48); battlements(22, 52, 60);
  // Side towers.
  wall(4, 34, 22, 66); roof(15, 34, 13, 20); window_(13, 48); window_(13, 66);
  wall(78, 34, 22, 66); roof(89, 34, 13, 20); window_(87, 48); window_(87, 66);
  // Central keep.
  wall(40, 24, 24, 34); roof(52, 24, 14, 22); window_(50, 34);
  // Gate: arch with a wooden door.
  for (let j = 0; j < 30; j++) {
    const half = j < 7 ? Math.round(Math.sqrt(49 - (7 - j) ** 2) * 1.3) : 9;
    p.rect(52 - half, 70 + j, half * 2, 1, j < 3 ? C.rockDeep : C.wood);
  }
  for (let i = 45; i < 60; i += 4) p.rect(i, 74, 1, 26, C.roofDark);
  p.rect(43, 86, 18, 1, C.roofDark);
  // Pennants on the roof tips.
  const pennant = (x: number, y: number) => { p.rect(x, y - 8, 1, 9, C.outline); p.rect(x + 1, y - 8, 5, 2, C.flag); p.rect(x + 1, y - 6, 3, 1, C.flag); };
  pennant(15, 13); pennant(89, 13); pennant(52, 1);
  p.outline(C.outline);
  return p;
}

function drawCave(): Px {
  const p = new Px(100, 64);
  // Rocky mound: a lumpy dome.
  for (let x = 0; x < 100; x++) {
    const u = (x - 50) / 48;
    if (Math.abs(u) > 1) continue;
    const top = Math.round(64 - 58 * Math.sqrt(1 - u * u) - 3 * Math.sin(x * 0.45) - 2 * Math.sin(x * 0.17 + 1));
    for (let y = Math.max(2, top); y < 64; y++) {
      const shade = x > 62 || y > 54 ? C.rockDark : C.rock;
      p.set(x, y, shade);
      if (y < top + 3 && x < 56) p.set(x, y, C.rockLight);
    }
  }
  // Rock cracks.
  for (const [x, y, l] of [[18, 40, 6], [72, 30, 5], [30, 22, 4], [80, 48, 4]] as const) for (let i = 0; i < l; i++) p.set(x + i, y + (i % 2), C.rockDeep);
  // Grass cap.
  for (let x = 20; x < 82; x++) {
    let y = 0;
    while (y < 63 && !p.get(x, y)) y++;
    const depth = 2 + (hash(x, 3) % 3);
    for (let j = 0; j < depth; j++) p.set(x, y + j, j === 0 ? C.grassLight : C.grass);
  }
  // Entrance: dark arch.
  for (let j = 0; j < 34; j++) {
    const yy = 30 + j;
    const half = j < 12 ? Math.round(17 * Math.sqrt(1 - ((12 - j) / 12) ** 2)) : 17;
    p.rect(50 - half, yy, half * 2, 1, j < 2 ? C.rockDeep : C.cave);
    if (half > 2) { p.set(50 - half, yy, C.rockDeep); p.set(50 + half - 1, yy, C.rockDeep); }
  }
  p.outline(C.rockDeep);
  return p;
}

function drawValley(): Px {
  const p = new Px(112, 62);
  const hillDome = (cx: number, rx: number, h: number, body: number, light: number, shade: number) => {
    for (let x = Math.round(cx - rx); x <= Math.round(cx + rx); x++) {
      const u = (x - cx) / rx;
      const top = Math.round(62 - h * Math.sqrt(Math.max(0, 1 - u * u)));
      for (let y = top; y < 62; y++) p.set(x, y, u > 0.45 ? shade : body);
      p.set(x, top, light); p.set(x, top + 1, light);
      if (u < -0.1 && u > -0.7) p.set(x, top + 2, light);
    }
  };
  hillDome(72, 40, 58, C.grass, C.grassLight, C.grassShade); // back hill
  // Little trees on the back hill.
  for (const [x, y] of [[62, 14], [80, 18], [92, 30]] as const) { p.ellipse(x, y, 3, 3, C.grassDark); p.rect(x, y + 3, 1, 3, C.wood); }
  hillDome(34, 34, 38, C.hill, C.grassLight, C.grass); // front hill
  // Stream running down the valley between the hills.
  let x = 54;
  for (let y = 30; y < 62; y++) {
    x += Math.round(Math.sin(y * 0.35) * 1.2);
    const w = 2 + Math.floor((y - 30) / 12);
    p.rect(x - w, y, w * 2, 1, C.water);
    p.set(x - w + 1, y, C.waterLight);
  }
  // Flowers on the front hill.
  for (const [fx, fy, c] of [[22, 40, C.white], [30, 36, C.flowerYellow], [42, 44, C.flowerRed], [16, 50, C.flowerYellow]] as const) p.set(fx, fy, c);
  p.outline(C.grassDark);
  return p;
}

function drawFlowers(): Px {
  const p = new Px(22, 7);
  const f = (x: number, y: number, c: number) => { p.rect(x, y + 2, 1, 3, C.grassDark); p.set(x - 1, y, c); p.set(x + 1, y, c); p.set(x, y - 1, c); p.set(x, y + 1, c); p.set(x, y, C.flowerYellow); };
  f(3, 2, C.white); f(10, 3, C.flowerRed); f(17, 2, C.white);
  return p;
}

/** Generated landmark textures, created once per game. */
export function ensureMapArt(scene: Phaser.Scene): void {
  if (scene.textures.exists('map-castle')) return;
  drawCastle().toTexture(scene, 'map-castle');
  drawCave().toTexture(scene, 'map-cave');
  drawValley().toTexture(scene, 'map-valley');
  drawFlowers().toTexture(scene, 'map-flowers');
}

// ---------------------------------------------------------------------------------------------
// Landmark compositions (art pixels, relative to the landmark's ground point, bottom-centre).
// ---------------------------------------------------------------------------------------------

export interface LandmarkPart {
  key: string;
  frame?: string;
  /** Horizontal offset of the part's bottom-centre, art pixels. */
  dx: number;
  /** Height above the ground line, art pixels (0 = standing on it). */
  up?: number;
  w: number;
  h: number;
  /** Art pixels per frame pixel (SunnyLand stand-ins 'k_*' are pre-scaled 4x: 0.25). */
  px?: number;
  flip?: boolean;
  anim?: string;
  twinkle?: boolean;
  /** Draw behind the other parts. */
  back?: boolean;
}

export const LANDMARKS: Record<string, LandmarkPart[]> = {
  // Counting Forest: a big tree in a clearing with bushes, mushrooms and flowers.
  forest: [
    { key: 'sunny', frame: 'prop_tree', dx: 4, w: 119, h: 111, back: true },
    { key: 'sunny', frame: 'prop_bush', dx: -40, w: 46, h: 28 },
    { key: 'sunny', frame: 'prop_shrooms', dx: 42, w: 16, h: 15 },
    { key: 'map-flowers', dx: 22, w: 22, h: 7 },
  ],
  // Addition Valley: two green hills with a stream running out of the valley.
  valley: [
    { key: 'map-valley', dx: 0, w: 112, h: 62 },
  ],
  // Subtraction Cave: rocky mound with a dark entrance, boulders and crystals.
  cave: [
    { key: 'map-cave', dx: -10, w: 100, h: 64 },
    { key: 'sunny', frame: 'prop_rock_1', dx: 48, w: 53, h: 53, back: true },
    { key: 'sunny', frame: 'gem_0', dx: -48, w: 15, h: 13, twinkle: true },
    { key: 'sunny', frame: 'gem_0', dx: 26, w: 15, h: 13, twinkle: true },
  ],
  // Number Kingdom: a cottage with its garden.
  kingdom: [
    { key: 'sunny', frame: 'prop_house', dx: -10, w: 87, h: 108 },
    { key: 'sunny', frame: 'prop_bush', dx: 40, w: 46, h: 28 },
    { key: 'map-flowers', dx: -44, w: 22, h: 7 },
  ],
  // Pattern Castle: the final destination, with waving flags and magic stars.
  castle: [
    { key: 'map-castle', dx: 0, w: 104, h: 100 },
    { key: 'sunny', frame: 'k_flag_a', dx: -66, w: 16, h: 16, px: 0.25, anim: 'flag-wave', up: 0 },
    { key: 'sunny', frame: 'star', dx: -46, up: 92, w: 16, h: 15, twinkle: true },
    { key: 'sunny', frame: 'star', dx: 50, up: 84, w: 16, h: 15, twinkle: true },
  ],
};

/** Bounding box of a landmark (art pixels): width and height above the ground line. */
export function landmarkSize(theme: string): { w: number; h: number; minX: number } {
  const parts = LANDMARKS[theme] ?? [];
  let minX = 0, maxX = 0, h = 0;
  for (const p of parts) {
    minX = Math.min(minX, p.dx - p.w / 2);
    maxX = Math.max(maxX, p.dx + p.w / 2);
    h = Math.max(h, (p.up ?? 0) + p.h);
  }
  return { w: maxX - minX, h, minX };
}

// ---------------------------------------------------------------------------------------------
// The meadow, distant hills, trail and shadows: one texture per layout, at the map's pixel scale.
// ---------------------------------------------------------------------------------------------

export interface GroundSpec {
  layout: MapLayout;
  /** Pixel scale (game px per art pixel). */
  s: number;
  /** Trail half-width (game px). */
  pathR: number;
  W: number;
  H: number;
  /** Trail segment index -> open (segment i leads to level i+2; -1 is the lead-in). */
  open: (seg: number) => boolean;
  /** Ground shadows: centre x, ground y, half width (game px). */
  shadows: { x: number; y: number; rx: number }[];
  /** Areas where no flowers should be scattered (game px). */
  keepClear: MapBox[];
}

export function paintGround(scene: Phaser.Scene, key: string, g: GroundSpec): void {
  const { s, layout } = g;
  const w = Math.ceil(g.W / s) + 1, h = Math.ceil(g.H / s) + 1;
  const p = new Px(w, h);
  const hz = layout.horizon / s;

  // Distant hills on the horizon (soft colours), lower ones in front.
  const hills = (base: number, amp: number, freq: number, phase: number, body: number, light: number) => {
    for (let x = 0; x < w; x++) {
      const top = Math.round(base - amp * (0.55 + 0.45 * Math.sin(x * freq + phase)) - amp * 0.35 * Math.sin(x * freq * 2.7 + phase * 2));
      for (let y = Math.max(0, top); y <= Math.ceil(hz) + 2; y++) p.set(x, y, y <= top + 1 ? light : body);
    }
  };
  hills(hz - 4, 26, 0.021, 0.6, C.farHill, C.farHillLight);
  hills(hz + 2, 14, 0.034, 2.1, C.nearHill, C.farHillLight);

  // Meadow with a gently rolling top edge.
  const edge = (x: number) => Math.round(hz + 2 * Math.sin(x * 0.05) + 1.5 * Math.sin(x * 0.13 + 1));
  for (let x = 0; x < w; x++) {
    const top = edge(x);
    p.set(x, top - 1, C.grassDark);
    for (let y = top; y < h; y++) p.set(x, y, y < top + 2 ? C.grassLight : C.grass);
  }
  // Raised hills that the hill-top levels stand on: lighter tops, shaded lower slopes.
  for (const n of layout.nodes.filter((nd) => nd.high)) {
    const cx = n.x / s;
    const rx = Math.max(n.landmark.w, n.label.w) / s / 2 + 10;
    const topY = (n.landmark.y + n.landmark.h) / s - 6;
    const botY = (n.y + n.marker.h / 2) / s + 4;
    const cy = (topY + botY) / 2, ry = (botY - topY) / 2;
    // Lower slope: dark outline and a shaded band below the hill top.
    p.ellipse(cx, cy + 4, rx + 1, ry + 4, C.grassDark, 'bottom');
    p.ellipse(cx, cy + 3, rx, ry + 3, C.grassShade, 'bottom');
    p.ellipse(cx, cy, rx, ry, C.hill);
    for (let x = Math.round(cx - rx * 0.8); x < cx - rx * 0.1; x++) {
      const t = 1 - ((x - cx) / rx) ** 2;
      p.set(x, Math.round(cy - ry * Math.sqrt(Math.max(0, t))) + 1, C.grassLight);
    }
  }
  // Grass texture: small tufts and light specks.
  for (let y = Math.ceil(hz) + 4; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const r = hash(x, y, 7);
      if (r % 151 === 0) { p.set(x, y, C.grassShade); p.set(x - 1, y - 1, C.grassShade); p.set(x + 1, y - 1, C.grassShade); }
      else if (r % 311 === 0) p.set(x, y, C.grassLight);
    }
  }
  // Shadows under landmarks and props (grounds them on the meadow).
  for (const sh of g.shadows) p.ellipse(sh.x / s, sh.y / s, sh.rx / s, 2.2, C.grassShade);

  // Trail. Open sections: sandy path with a dirt edge; sections still locked: stepping stones.
  const r = Math.max(3, Math.round(g.pathR / s));
  const fill = new Uint8Array(w * h);
  const ring = new Uint8Array(w * h);
  const stamp = (mask: Uint8Array, cx: number, cy: number, rad: number) => {
    for (let y = Math.floor(cy - rad); y <= Math.ceil(cy + rad); y++) {
      for (let x = Math.floor(cx - rad); x <= Math.ceil(cx + rad); x++) {
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        if ((x - cx) ** 2 + (y - cy) ** 2 <= rad * rad + 0.5) mask[y * w + x] = 1;
      }
    }
  };
  let dist = 0;
  let lastStone = -1e9;
  layout.path.forEach((pt, i) => {
    if (i > 0) dist += Math.hypot(pt.x - layout.path[i - 1].x, pt.y - layout.path[i - 1].y);
    const cx = pt.x / s, cy = pt.y / s;
    if (g.open(pt.seg)) {
      stamp(ring, cx, cy, r + 1);
      stamp(fill, cx, cy, r);
    } else if (dist - lastStone >= 30) {
      lastStone = dist;
      p.ellipse(cx, cy + 1, r * 0.7 + 0.6, r * 0.45 + 0.6, C.sandShade);
      p.ellipse(cx, cy, r * 0.7, r * 0.45, C.sand);
    }
  });
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (fill[k]) {
        const below = y + 1 < h && !fill[k + w];
        p.set(x, y, below ? C.sandShade : hash(x, y, 3) % 11 === 0 ? C.sandShade : C.sand);
      } else if (ring[k]) p.set(x, y, C.dirt);
    }
  }

  // A few flowers scattered on open meadow (never under the interface).
  const clear = (x: number, y: number) => !g.keepClear.some((b) => x * s > b.x - 6 && x * s < b.x + b.w + 6 && y * s > b.y - 6 && y * s < b.y + b.h + 6);
  for (let y = Math.ceil(hz) + 10; y < h - 2; y += 3) {
    for (let x = 2; x < w - 2; x += 3) {
      const v = hash(x, y, 11);
      if (v % 233 !== 0 || fill[y * w + x] || ring[y * w + x] || !clear(x, y)) continue;
      const c = [C.white, C.flowerYellow, C.flowerRed][v % 3];
      p.set(x - 1, y, c); p.set(x + 1, y, c); p.set(x, y - 1, c); p.set(x, y + 1, c); p.set(x, y, C.flowerYellow);
    }
  }
  p.toTexture(scene, key);
}
