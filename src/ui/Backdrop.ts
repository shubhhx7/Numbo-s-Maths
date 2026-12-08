import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, TILE } from '../config/GameConfig';
import { THEMES } from '../config/themes';
import type { ThemeId } from '../types/level';
import { AssetManager } from '../systems/AssetManager';
import { reducedMotion } from '../systems/Services';

export interface Backdrop {
  update(time: number): void;
  groundY: number;
}

/**
 * Animated scenic backdrop shared by menu-style screens: gradient sky, drifting clouds,
 * a far background layer and a strip of themed ground tiles.
 */
export function createBackdrop(scene: Phaser.Scene, themeId: ThemeId = 'forest', opts: { ground?: boolean; decor?: boolean } = {}): Backdrop {
  const theme = THEMES[themeId];
  const sky = scene.add.graphics().setDepth(-100);
  sky.fillGradientStyle(theme.sky, theme.sky, theme.skyBottom, theme.skyBottom, 1);
  sky.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  const farKey = AssetManager.image(scene, theme.far);
  const far = scene.add.tileSprite(0, 0, GAME_WIDTH / 0.82, (GAME_HEIGHT + 60) / 0.82, farKey).setOrigin(0).setScale(0.82).setDepth(-90);
  const clouds: Phaser.GameObjects.Image[] = [];
  if (theme.clouds) {
    for (let i = 0; i < 5; i++) {
      const key = `decor-cloud${(i % 4) + 1}`;
      if (scene.textures.exists(key)) clouds.push(scene.add.image(i * 300 + 60, 60 + ((i * 53) % 120), key).setDepth(-70).setScale(0.8 + (i % 3) * 0.15));
    }
  }
  const groundY = GAME_HEIGHT - TILE * 1.5;
  if (opts.ground !== false && scene.textures.exists('tiles')) {
    const blit = scene.add.blitter(0, 0, 'tiles').setDepth(-10);
    for (let c = 0; c * TILE < GAME_WIDTH; c++) {
      blit.create(c * TILE, groundY, `terrain_${theme.terrain}_block_top`);
      blit.create(c * TILE, groundY + TILE, `terrain_${theme.terrain}_block_center`);
    }
  }
  if (opts.decor !== false && opts.ground !== false) {
    const items: [string, number, number][] = [['decor-tree', 90, 1], ['decor-bush1', 300, 0.9], ['decor-treePine', 1170, 1], ['decor-bushAlt1', 980, 0.9]];
    for (const [key, x, s] of items) if (scene.textures.exists(key)) scene.add.image(x, groundY + 6, key).setOrigin(0.5, 1).setScale(s).setDepth(-20);
  }
  return {
    groundY,
    update(time: number) {
      if (reducedMotion()) return;
      far.tilePositionX = time * 0.004;
      // Clouds drift slowly and wrap around.
      clouds.forEach((c, i) => { c.x = ((i * 300 + 60 + time * 0.012 * (1 + (i % 2) * 0.4)) % (GAME_WIDTH + 300)) - 150; });
    },
  };
}

/** A small floating, bobbing Numbo for menus. */
export function menuNumbo(scene: Phaser.Scene, x: number, y: number, scale = 1, anim = 'numbo-idle'): Phaser.GameObjects.Sprite {
  const f = AssetManager.frame(scene, 'characters', 'character_green_idle');
  const s = scene.add.sprite(x, y, f.key, f.frame).setOrigin(0.5, 1).setScale(scale);
  if (scene.anims.exists(anim)) s.play(anim);
  return s;
}
