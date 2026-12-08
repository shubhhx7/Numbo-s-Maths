import Phaser from 'phaser';
import { COLORS, FONT } from '../config/GameConfig';

export interface TextOpts {
  color?: string;
  stroke?: string;
  strokeThickness?: number;
  align?: 'left' | 'center' | 'right';
  wrap?: number;
  bold?: boolean;
  origin?: [number, number];
  shadow?: boolean;
  lineSpacing?: number;
}

/** Large, high-contrast rounded text with an outline (readable on any background). */
export function txt(scene: Phaser.Scene, x: number, y: number, text: string, size = 32, opts: TextOpts = {}): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, text, {
    fontFamily: FONT,
    fontSize: `${size}px`,
    fontStyle: opts.bold === false ? 'normal' : 'bold',
    color: opts.color ?? '#ffffff',
    stroke: opts.stroke ?? COLORS.navyCss,
    strokeThickness: opts.strokeThickness ?? Math.max(3, Math.round(size * 0.16)),
    align: opts.align ?? 'center',
    wordWrap: opts.wrap ? { width: opts.wrap, useAdvancedWrap: true } : undefined,
    lineSpacing: opts.lineSpacing ?? 4,
  });
  const [ox, oy] = opts.origin ?? [0.5, 0.5];
  t.setOrigin(ox, oy);
  if (opts.shadow) t.setShadow(0, 4, 'rgba(29,43,83,0.35)', 0, true, true);
  return t;
}

/** Dark text without outline, for use on white panels. */
export function darkTxt(scene: Phaser.Scene, x: number, y: number, text: string, size = 28, opts: TextOpts = {}): Phaser.GameObjects.Text {
  return txt(scene, x, y, text, size, { color: COLORS.navyCss, strokeThickness: 0, ...opts });
}

/** White rounded panel with navy outline and a soft drop shadow. */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, opts: { fill?: number; alpha?: number; radius?: number; border?: number } = {}): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  drawPanel(g, x, y, w, h, opts);
  return g;
}

export function drawPanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, opts: { fill?: number; alpha?: number; radius?: number; border?: number } = {}): void {
  const r = opts.radius ?? 24;
  g.fillStyle(COLORS.navy, 0.3);
  g.fillRoundedRect(x - w / 2, y - h / 2 + 7, w, h, r);
  g.fillStyle(opts.fill ?? 0xffffff, opts.alpha ?? 1);
  g.fillRoundedRect(x - w / 2, y - h / 2, w, h, r);
  if ((opts.border ?? 5) > 0) {
    g.lineStyle(opts.border ?? 5, COLORS.navy, 1);
    g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, r);
  }
}
