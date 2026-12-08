import { GAME_HEIGHT, GAME_WIDTH } from '../config/GameConfig';

/** Narrowest and widest aspect ratios the layout adapts to. Outside this range the game is centred. */
export const MIN_ASPECT = 1.25;
export const MAX_ASPECT = 2.4;

/**
 * Responsive game size ("expand" strategy).
 *
 * The game keeps a base of 1280x720 game pixels and grows in one dimension so its aspect ratio
 * matches the screen: wide phones get a wider world view, 4:3 tablets get a taller one.
 * The canvas is then scaled uniformly to fill the screen, so nothing is stretched and there are
 * no letterbox strips.
 */
export function computeGameSize(viewW: number, viewH: number): { width: number; height: number } {
  if (!(viewW > 0) || !(viewH > 0)) return { width: GAME_WIDTH, height: GAME_HEIGHT };
  const aspect = Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, viewW / viewH));
  if (aspect >= GAME_WIDTH / GAME_HEIGHT) return { width: Math.round(GAME_HEIGHT * aspect), height: GAME_HEIGHT };
  return { width: GAME_WIDTH, height: Math.round(GAME_WIDTH / aspect) };
}
