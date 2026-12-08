export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;
export const TILE = 64;

/** Movement tuned for young children: forgiving, floaty but responsive. */
export const PHYSICS = {
  gravity: 2000,
  runSpeed: 330,
  groundAccel: 2600,
  groundDecel: 3200,
  airAccel: 1800,
  airDecel: 900,
  jumpVelocity: 940, // ~3.45 tiles high
  jumpCutMultiplier: 0.45, // releasing jump early gives a short hop
  coyoteMs: 120,
  jumpBufferMs: 150,
  maxFallSpeed: 950,
  springVelocity: 1380,
  stompBounce: 640,
  knockbackX: 300,
  knockbackY: 420,
  invulnerableMs: 1600,
  respawnInvulnerableMs: 1200,
};

/**
 * SunnyLand pixel art is drawn at whole-number scales with nearest-neighbour filtering:
 * characters, critters, pickups and props at 3x, terrain tiles at 4x (16 px -> the 64 px grid).
 */
export const PIXEL = { actor: 3, terrain: 4 };

export const PLAYER = {
  // Numbo is the SunnyLand fox: 33x32 frames drawn at 3x (visible fox spans x 5-25, y 9-32).
  scale: 3,
  // Body in unscaled frame coordinates: 42x60 px on screen, the same footprint as before,
  // so every jump in the level designs keeps its clearance.
  bodyWidth: 14,
  bodyHeight: 20,
  bodyOffsetX: 8,
  bodyOffsetY: 12,
  maxHearts: 3,
};

export const DEPTH = {
  sky: -100,
  far: -90,
  mid: -80,
  clouds: -70,
  decorBack: 2,
  tiles: 10,
  decorFront: 12,
  items: 20,
  blocks: 22,
  enemies: 25,
  player: 30,
  fx: 40,
  worldUi: 50,
};

/** Vibrant, cohesive palette (see src/ui/theme.ts for the full design tokens). */
export const COLORS = {
  navy: 0x243354,
  navyCss: '#243354',
  white: 0xffffff,
  yellow: 0xffc83d,
  yellowCss: '#ffc83d',
  green: 0x25c878,
  greenCss: '#25c878',
  red: 0xff6b6b,
  blue: 0x367bf5,
  blueCss: '#367bf5',
  orange: 0xff9345,
  orangeCss: '#ff9345',
  purple: 0xa78bfa,
  panel: 0xfff9ef,
  panelShadow: 0x243354,
  sky: 0x70cfff,
  grass: 0x53c94f,
};

export const FONT = '"Arial Rounded MT Bold", "Trebuchet MS", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export const STORAGE_TEST_FLAG = 'numbo-test';
