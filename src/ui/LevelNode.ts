import Phaser from 'phaser';
import { Button } from './Button';
import { hasKids, INK, KG } from './kids';
import { markUi } from './layout';
import type { MapBox } from './mapLayout';
import { darkTxt } from './text';

export interface LevelNodeOpts {
  id: number;
  name: string;
  /** Marker centre (sits on the trail) and diameter. */
  x: number;
  y: number;
  d: number;
  /** Name plate box (just above the marker). */
  plate: MapBox;
  fontSize: number;
  unlocked: boolean;
  completed: boolean;
  /** Best reward stars (0-3) from the saved progress. */
  stars: number;
  /** The level's magic number star has been found. */
  storyStar: boolean;
  /** The level Numbo should play next: a soft pulsing glow. */
  current: boolean;
  motion: boolean;
  onSelect: () => void;
}

const PLATE_FILL = 0xfff6dc;
const PLATE_EDGE = 0x8a5a2b;

/** Name plate size for the longest level name at this font size. */
export function measurePlate(scene: Phaser.Scene, names: string[], fontSize: number, maxW: number): { w: number; h: number } {
  const probe = darkTxt(scene, 0, 0, '', fontSize);
  let widest = 0;
  for (const n of names) widest = Math.max(widest, probe.setText(n).width);
  probe.destroy();
  const star = Math.round(fontSize * 1.05);
  return { w: Math.min(maxW, Math.ceil(widest + fontSize * 1.3)), h: Math.ceil(fontSize * 1.25 + star + 12) };
}

/**
 * One level on the world map: a round Kids GUI marker with the level number (locked: padlock,
 * completed: green, next to play: glowing), and right above it a slim cream plate with the level
 * name and the best reward stars. Clicking / tapping the marker starts the level.
 */
export class LevelNode {
  readonly button: Button;
  readonly id: number;
  readonly unlocked: boolean;
  readonly x: number;
  readonly y: number;

  constructor(scene: Phaser.Scene, o: LevelNodeOpts) {
    this.id = o.id;
    this.unlocked = o.unlocked;
    this.x = o.x;
    this.y = o.y;
    const depth = 100;

    if (o.current && o.unlocked) {
      const glow = scene.add.circle(o.x, o.y, o.d * 0.62, 0xfff2a8, 0.55).setDepth(depth - 1);
      if (o.motion) scene.tweens.add({ targets: glow, scale: 1.16, alpha: 0.18, duration: 850, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    }

    // Locked markers use the orange base too; the disabled state greys it out (no pink highlights).
    const color = o.completed ? 'green' : 'yellow';
    const aria = `Level ${o.id}: ${o.name}${o.unlocked ? '' : ' (locked)'}${o.completed ? `, ${o.stars} stars` : ''}`;
    this.button = new Button(scene, o.x, o.y, o.unlocked ? String(o.id) : '', o.onSelect, {
      round: true, width: o.d, height: o.d, color, fontSize: Math.round(o.d * 0.5), disabled: !o.unlocked, ariaLabel: aria, primary: false,
      icon: o.unlocked || hasKids(scene, 'lock') ? undefined : 'icon-lock',
    });
    this.button.setDepth(depth + 1);
    if (!o.unlocked && hasKids(scene, 'lock')) {
      const lock = scene.add.image(0, 0, KG, 'lock');
      lock.setScale((o.d * 0.5) / lock.height);
      this.button.decorate(lock);
    }
    if (o.storyStar) {
      // The magic number star found in this level: a small badge on the marker's rim.
      const r = o.d * 0.36;
      this.button.decorate(scene.add.image(r, -r, 'ui-star').setDisplaySize(o.d * 0.38, o.d * 0.38));
    }

    // Name plate: level name and the best reward stars.
    const b = o.plate;
    const g = scene.add.graphics().setDepth(depth);
    g.fillStyle(0x3b1d12, 0.22).fillRoundedRect(b.x + 2, b.y + 4, b.w, b.h, 14);
    g.fillStyle(PLATE_FILL, o.unlocked ? 1 : 0.85).fillRoundedRect(b.x, b.y, b.w, b.h, 14);
    g.lineStyle(3, PLATE_EDGE, 1).strokeRoundedRect(b.x, b.y, b.w, b.h, 14);
    markUi(g, `name ${o.name}`, () => b);
    const star = Math.round(o.fontSize * 1.05);
    const name = darkTxt(scene, o.x, b.y + 6 + o.fontSize * 0.62, o.name, o.fontSize, { color: o.unlocked ? INK.red : '#7a6a58' }).setDepth(depth);
    if (name.width > b.w - 12) name.setScale((b.w - 12) / name.width);
    const sy = b.y + b.h - 6 - star / 2;
    for (let s = 0; s < 3; s++) {
      scene.add.image(o.x + (s - 1) * (star + 4), sy, s < o.stars ? 'ui-star' : 'ui-star-outline')
        .setDisplaySize(star, star).setAlpha(o.unlocked ? 1 : 0.45).setDepth(depth);
    }
  }
}
