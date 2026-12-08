import Phaser from 'phaser';
import { COLORS, FONT } from '../config/GameConfig';
import { uiParchment } from './kids';
import { PALETTE, RADIUS, SHADOW } from './theme';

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
  if (opts.shadow) t.setShadow(0, 5, 'rgba(36,51,84,0.35)', 0, true, true);
  return t;
}

/** Warm dark-brown text without outline, for parchment, cards and number plates. */
export function darkTxt(scene: Phaser.Scene, x: number, y: number, text: string, size = 28, opts: TextOpts = {}): Phaser.GameObjects.Text {
  return txt(scene, x, y, text, size, { color: PALETTE.textCss, strokeThickness: 0, ...opts });
}

export interface PanelOpts { fill?: number; alpha?: number; radius?: number; border?: number; borderColor?: number; shadow?: boolean }

/** Warm off-white rounded panel with a soft drop shadow (no heavy outline). */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, opts: PanelOpts = {}): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  drawPanel(g, x, y, w, h, opts);
  return g;
}

export function drawPanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, opts: PanelOpts = {}): void {
  const r = Math.min(opts.radius ?? RADIUS.lg, h / 2);
  if (opts.shadow !== false) {
    g.fillStyle(COLORS.navy, SHADOW.alpha);
    g.fillRoundedRect(x - w / 2, y - h / 2 + SHADOW.offset, w, h, r);
  }
  g.fillStyle(opts.fill ?? COLORS.panel, opts.alpha ?? 1);
  g.fillRoundedRect(x - w / 2, y - h / 2, w, h, r);
  if ((opts.border ?? 0) > 0) {
    g.lineStyle(opts.border ?? 0, opts.borderColor ?? PALETTE.panelEdge, 1);
    g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, r);
  }
}

/**
 * A Kids GUI leafy parchment panel registered with the layout audit (independent UI element).
 * (x, y, w, h) describe the cream body; corner leaves overhang decoratively.
 */
export function uiPanel(scene: Phaser.Scene, name: string, x: number, y: number, w: number, h: number, opts: PanelOpts = {}): Phaser.GameObjects.NineSlice | Phaser.GameObjects.Graphics {
  return uiParchment(scene, name, x, y, w, h, { alpha: opts.alpha });
}
