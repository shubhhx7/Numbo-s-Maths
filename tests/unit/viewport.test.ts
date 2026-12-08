import { describe, expect, it } from 'vitest';
import { computeGameSize, MAX_ASPECT, MIN_ASPECT } from '../../src/systems/viewport';

describe('computeGameSize (responsive expand strategy)', () => {
  const cases: [number, number][] = [
    [1920, 1080], [1366, 768], [1280, 720], [1024, 768], [1180, 820],
    [844, 390], [915, 412], [667, 375], [640, 360], [2560, 1080],
  ];

  it.each(cases)('%ix%i fills the screen with no distortion and never below 1280x720', (w, h) => {
    const s = computeGameSize(w, h);
    expect(s.width).toBeGreaterThanOrEqual(1280);
    expect(s.height).toBeGreaterThanOrEqual(720);
    // Same shape as the screen (within rounding) => the canvas covers it exactly, no strips.
    expect(Math.abs(s.width / s.height - w / h)).toBeLessThan(0.005);
    // One dimension stays at the base size.
    expect(s.width === 1280 || s.height === 720).toBe(true);
  });

  it('wide phones see more of the world horizontally', () => {
    expect(computeGameSize(844, 390)).toEqual({ width: 1558, height: 720 });
  });

  it('4:3 tablets get extra height instead of letterboxing', () => {
    expect(computeGameSize(1024, 768)).toEqual({ width: 1280, height: 960 });
  });

  it('clamps extreme shapes (portrait windows, super-ultrawide)', () => {
    const tall = computeGameSize(390, 844);
    expect(tall.width / tall.height).toBeCloseTo(MIN_ASPECT, 2);
    const wide = computeGameSize(5000, 1000);
    expect(wide.width / wide.height).toBeCloseTo(MAX_ASPECT, 2);
  });

  it('falls back to the base size for an unmeasured screen', () => {
    expect(computeGameSize(0, 0)).toEqual({ width: 1280, height: 720 });
  });
});
