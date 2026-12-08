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

export const PLAYER = {
  scale: 0.7,
  // Body in unscaled 128x128 frame coordinates (visible pixels span x 22-106, y 26-128).
  bodyWidth: 56,
  bodyHeight: 84,
  bodyOffsetX: 36,
  bodyOffsetY: 44,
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

export const COLORS = {
  navy: 0x1d2b53,
  navyCss: '#1d2b53',
  white: 0xffffff,
  yellow: 0xffd84d,
  yellowCss: '#ffd84d',
  green: 0x3ec46d,
  greenCss: '#3ec46d',
  red: 0xff6b6b,
  blue: 0x4fa8ff,
  blueCss: '#4fa8ff',
  orange: 0xffa23a,
  purple: 0xa78bfa,
  panel: 0xffffff,
  panelShadow: 0x1d2b53,
  sky: 0xbde8ff,
};

export const FONT = '"Arial Rounded MT Bold", "Trebuchet MS", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export const STORAGE_TEST_FLAG = 'numbo-test';
