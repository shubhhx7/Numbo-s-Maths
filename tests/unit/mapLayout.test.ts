import { describe, expect, it } from 'vitest';
import { layoutMap, overlaps, type MapLayoutInput } from '../../src/ui/mapLayout';

// Landmark sizes (art px) of forest, valley, cave, kingdom, castle at the map's 2x pixel scale.
const LANDMARKS = [[127, 111], [112, 62], [135, 64], [119, 108], [132, 107]].map(([w, h]) => ({ w: w * 2, h: h * 2 }));

function input(w: number, h: number, opts: Partial<MapLayoutInput> = {}): MapLayoutInput {
  return {
    left: 24, right: w - 24, top: 100, bottom: h - 24, screenW: w, reserve: null,
    nodeD: 84, labelW: 214, labelH: 66, gap: 10, pathR: 14, landmarks: LANDMARKS, fox: { w: 44, h: 52 }, ...opts,
  };
}

// Game sizes for 16:9 desktops, 4:3 tablets and wide phones (the game height is never below 720).
const SIZES: [number, number][] = [[1280, 720], [1280, 960], [1556, 720], [1617, 720], [1728, 720]];

describe('world map layout', () => {
  for (const [w, h] of SIZES) {
    it(`${w}x${h}: five levels on a connected trail with nothing overlapping`, () => {
      const lay = layoutMap(input(w, h));
      expect(lay.issues).toEqual([]);
      expect(lay.nodes).toHaveLength(5);
      // Left to right, hill levels (1, 3, 5) above the meadow levels (2, 4).
      for (let i = 1; i < 5; i++) expect(lay.nodes[i].x).toBeGreaterThan(lay.nodes[i - 1].x);
      expect(lay.nodes[0].y).toBeLessThan(lay.nodes[1].y);
      expect(lay.nodes[2].y).toBeLessThan(lay.nodes[3].y);
      // The trail starts at the screen edge, passes through every marker centre and has no gaps.
      expect(lay.path[0].x).toBe(0);
      for (const n of lay.nodes) expect(lay.path.some((p) => Math.hypot(p.x - n.x, p.y - n.y) < 1)).toBe(true);
      for (let i = 1; i < lay.path.length; i++) {
        expect(Math.hypot(lay.path[i].x - lay.path[i - 1].x, lay.path[i].y - lay.path[i - 1].y)).toBeLessThan(12);
      }
      // Landmarks stand on the meadow (below the horizon) and inside the screen.
      for (const n of lay.nodes) {
        expect(n.landmark.y + n.landmark.h).toBeGreaterThan(lay.horizon);
        expect(n.landmark.y).toBeGreaterThanOrEqual(100);
        expect(n.marker.y + n.marker.h).toBeLessThanOrEqual(h - 24);
      }
    });
  }

  it('keeps the trail, markers and Numbo clear of the Celebrate button', () => {
    const reserve = { x: 640 - 170, y: 720 - 24 - 92, w: 340, h: 92 };
    const lay = layoutMap(input(1280, 720, { reserve }));
    expect(lay.issues).toEqual([]);
    for (const p of lay.path) expect(overlaps({ x: p.x - 14, y: p.y - 14, w: 28, h: 28 }, reserve)).toBe(false);
    for (const n of lay.nodes) expect(overlaps(n.fox.box, reserve)).toBe(false);
  });

  it('reports a layout that cannot fit instead of overlapping silently', () => {
    const lay = layoutMap(input(1280, 720, { landmarks: LANDMARKS.map((l) => ({ w: l.w, h: l.h * 2 })) }));
    expect(lay.issues.length).toBeGreaterThan(0);
  });
});
