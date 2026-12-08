import { COLORS } from '../config/GameConfig';

/**
 * Design tokens: every screen uses these so the whole game shares one visual language.
 * Units are game pixels (the game renders at >= 1280x720 and is scaled to the screen).
 */

/** Spacing scale (8-point grid). */
export const SPACE = { xs: 8, sm: 16, md: 24, lg: 32, xl: 48 } as const;

/** Minimum distance between the screen edge (after safe-area insets) and any UI. */
export const EDGE = SPACE.md;

export const RADIUS = { sm: 14, md: 20, lg: 28 } as const;

/** Type scale. */
export const TYPE = {
  display: 84,
  title: 56,
  heading: 40,
  body: 30,
  small: 24,
  caption: 20,
} as const;

/** Button sizes (height). Hero = primary call to action. */
export const BTN = {
  hero: { w: 380, h: 96, font: 46 },
  lg: { w: 300, h: 84, font: 36 },
  md: { w: 240, h: 76, font: 30 },
  sm: { w: 200, h: 68, font: 28 },
  icon: 84,
} as const;

export const PALETTE = {
  skyTop: 0x4dbdfb,
  sky: COLORS.sky,
  skyBottom: 0xc9f0ff,
  grass: COLORS.grass,
  primary: COLORS.blue,
  gold: COLORS.yellow,
  orange: COLORS.orange,
  success: COLORS.green,
  ink: COLORS.navy,
  inkCss: COLORS.navyCss,
  inkSoftCss: '#7a5230',
  /** Main text on parchment (Kids GUI warm brown ink). */
  textCss: '#4a2a14',
  /** Borders of in-world number plates and speech bubbles. */
  plateEdge: 0x6b3f1d,
  plate: 0xfff6dc,
  panel: COLORS.panel,
  panelEdge: 0xe8c98a,
  successCss: '#178a52',
  orangeCss: '#c25a12',
} as const;

export const SHADOW = { offset: 6, alpha: 0.2 } as const;

/** Transition timings (ms). */
export const MOTION = { fade: 260, pop: 320 } as const;
