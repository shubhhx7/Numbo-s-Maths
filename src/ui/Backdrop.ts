import Phaser from 'phaser';
import { PIXEL, TILE } from '../config/GameConfig';
import { THEMES } from '../config/themes';
import type { ThemeId } from '../types/level';
import { AssetManager } from '../systems/AssetManager';
import { reducedMotion } from '../systems/Services';

export interface Backdrop {
  update(time: number): void;
  groundY: number;
  width: number;
  height: number;
}

/** SunnyLand props standing on the menu ground, per theme: [frame, x as a fraction of the width]. */
const MENU_PROPS: Record<ThemeId, [string, number][]> = {
  forest: [['prop_tree', 0.06], ['prop_bush', 0.25], ['prop_pine', 0.9], ['prop_bush', 0.72]],
  valley: [['prop_palm', 0.05], ['prop_bush', 0.3], ['prop_palm', 0.94], ['prop_rock', 0.7]],
  cave: [['prop_rock_1', 0.08], ['prop_shrooms', 0.3], ['prop_rock_2', 0.92]],
  kingdom: [['prop_house', 0.07], ['prop_bush', 0.26], ['prop_wooden_house', 0.92]],
  castle: [['prop_tree_house', 0.07], ['prop_bush', 0.3], ['prop_pine', 0.93], ['prop_shrooms', 0.75]],
};

/**
 * Animated scenic backdrop shared by menu-style screens, in the same SunnyLand pixel art as the
 * levels: sky-and-sea layer, jungle hills, a strip of grass terrain and a few props. Whole-number
 * scales only. Fills the whole screen at any size (the scene rebuilds it when the screen changes).
 */
export function createBackdrop(scene: Phaser.Scene, themeId: ThemeId = 'forest', opts: { ground?: boolean; decor?: boolean; groundY?: number } = {}): Backdrop {
  const theme = THEMES[themeId];
  const W = scene.scale.width, H = scene.scale.height;
  const groundY = Math.round(opts.groundY ?? H - TILE * 1.5);
  const pixel = scene.textures.exists('sl-back') && scene.textures.exists('sunny');
  const sky = scene.add.graphics().setDepth(-100);
  const top = pixel && !theme.dark ? 0x47f3ff : theme.sky;
  sky.fillGradientStyle(top, top, pixel && !theme.dark ? top : theme.skyBottom, pixel && !theme.dark ? top : theme.skyBottom, 1);
  sky.fillRect(0, 0, W, H);

  let far: Phaser.GameObjects.TileSprite | null = null;
  let mid: Phaser.GameObjects.TileSprite | null = null;
  if (pixel && !theme.dark) {
    // Sea horizon (row 113 of 240) a little above the ground line.
    const s = Math.max(2, Math.ceil(H / 240));
    // 239 rows from texel 1: the repeating sampler would otherwise draw the sea's bottom row as a seam on top.
    far = scene.add.tileSprite(0, Math.max(H, groundY + 60 + 127 * s - 40), Math.ceil(W / s) + 2, 239, 'sl-back').setOrigin(0, 1).setScale(s).setDepth(-90);
    far.tilePositionY = 1;
    if (themeId !== 'valley') {
      const m = Math.max(2, s - 1);
      mid = scene.add.tileSprite(0, Math.round(groundY - 250 * m / 2 - 89 * m + 40), Math.ceil(W / m) + 2, 366, 'sl-middle').setOrigin(0, 0).setScale(m).setDepth(-85);
      mid.tilePositionY = 1;
    }
  } else {
    const farKey = AssetManager.image(scene, theme.far);
    const tex = scene.textures.get(farKey).getSourceImage() as { height: number };
    const k = H / (tex.height || 768);
    far = scene.add.tileSprite(0, 0, W / k + 2, tex.height || 768, farKey).setOrigin(0, 0).setScale(k).setDepth(-90);
  }

  if (opts.ground !== false && pixel) {
    const blit = scene.add.blitter(0, 0, 'sunny').setDepth(-10);
    for (let c = 0; c * TILE < W; c++) {
      blit.create(c * TILE, groundY, theme.dark ? `t_fill_${2 + (c % 3)}` : `t_grass_${(c * 7) % 3}`);
      for (let r = 1; groundY + r * TILE < H; r++) blit.create(c * TILE, groundY + r * TILE, (c * 5 + r) % 9 === 0 ? 't_fill_rock' : 't_fill');
    }
    for (let c = 0; c * TILE < W; c++) {
      const h = (c * 2654435761) >>> 0;
      if (h % 5 === 0) scene.add.image(c * TILE, groundY - TILE + 6, 'sunny', `t_tuft_${h % 2}`).setOrigin(0, 0).setDepth(-12);
    }
    for (const [frame, fx] of MENU_PROPS[themeId]) {
      if (!scene.textures.get('sunny').has(frame)) continue;
      scene.add.image(Math.round(W * fx), groundY + 3, 'sunny', frame).setOrigin(0.5, 1).setScale(PIXEL.actor).setDepth(-20);
    }
  }
  void opts.decor;
  return {
    groundY,
    width: W,
    height: H,
    update(time: number) {
      if (reducedMotion()) return;
      if (far) far.tilePositionX = Math.round(time * 0.004);
      if (mid) mid.tilePositionX = Math.round(time * 0.008);
    },
  };
}

/** A small floating, bobbing Numbo for menus. */
export function menuNumbo(scene: Phaser.Scene, x: number, y: number, scale = 1, anim = 'numbo-idle'): Phaser.GameObjects.Sprite {
  const f = AssetManager.frame(scene, 'sunny', 'fox_idle_0');
  // Whole-number pixel scale (the fox frame is 32 px tall; scale 1 ~ 128 px like the old art).
  const s = scene.add.sprite(x, y, f.key, f.frame).setOrigin(0.5, 1).setScale(Math.max(3, Math.round(4 * scale)));
  if (scene.anims.exists(anim)) s.play(anim);
  return s;
}
