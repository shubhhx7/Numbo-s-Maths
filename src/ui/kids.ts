import Phaser from 'phaser';
import { FONT } from '../config/GameConfig';
import { markUi } from './layout';

/**
 * Kids GUI (CraftPix "Kids Fantasy Game GUI") building blocks: the primary UI design system.
 * Every helper falls back to plain shapes when the atlas is missing, so the game never breaks.
 * Frames are cut by scripts/prepare_kids_gui.py into the 'kidsgui' atlas.
 */
export const KG = 'kidsgui';

/** Painted-red ink used by the pack's lettering; dark rim for outlines. */
export const INK = { red: '#c8232f', redHex: 0xc8232f, rim: '#5a0c12', cream: '#fff6dc', creamHex: 0xfff6dc, wood: 0xf7d488, gold: 0xffd652 } as const;

export function hasKids(scene: Phaser.Scene, frame?: string): boolean {
  if (!scene.textures.exists(KG)) return false;
  return frame ? scene.textures.get(KG).has(frame) : true;
}

export function kgImage(scene: Phaser.Scene, x: number, y: number, frame: string): Phaser.GameObjects.Image {
  return hasKids(scene, frame) ? scene.add.image(x, y, KG, frame) : scene.add.image(x, y, '__WHITE').setVisible(false);
}

/** Parchment body insets inside the frame (grass leaves overhang two corners). */
const PARCH = { frame: 'parchment', l: 24, t: 22, r: 25, b: 28, corner: 62 } as const;
/** Wooden plank body insets (leaves all round). */
const PLANK = { frame: 'plank', l: 25, t: 23, r: 25, b: 24, side: 72 } as const;

export interface ParchmentOpts {
  /** Hide the grass trim (e.g. small chips) by tinting nothing; reserved for future variants. */
  alpha?: number;
  tint?: number;
}

/**
 * Leafy parchment panel (nine-slice). (x, y) is the centre of the cream body and w x h its size,
 * so layout code can treat it exactly like a rounded rectangle; leaves overhang decoratively.
 */
export function parchment(scene: Phaser.Scene, x: number, y: number, w: number, h: number, opts: ParchmentOpts = {}): Phaser.GameObjects.NineSlice | Phaser.GameObjects.Graphics {
  if (!hasKids(scene, PARCH.frame)) {
    const g = scene.add.graphics();
    g.fillStyle(0xf7d488, opts.alpha ?? 1).fillRoundedRect(x - w / 2, y - h / 2, w, h, Math.min(28, h / 2));
    return g;
  }
  // Scale the whole slice down for small panels so the rounded corners still fit.
  const s = Math.min(1, Math.min(w, h) / (PARCH.corner * 2 + 8));
  const fw = w / s + PARCH.l + PARCH.r;
  const fh = h / s + PARCH.t + PARCH.b;
  const ns = scene.add.nineslice(0, 0, KG, PARCH.frame, fw, fh, PARCH.corner, PARCH.corner, PARCH.corner, PARCH.corner + 4);
  ns.setScale(s);
  ns.setPosition(x + ((PARCH.r - PARCH.l) / 2) * s, y + ((PARCH.b - PARCH.t) / 2) * s);
  if (opts.alpha !== undefined) ns.setAlpha(opts.alpha);
  if (opts.tint !== undefined) ns.setTint(opts.tint);
  return ns;
}

/** Wooden plank (three-slice): (x, y) centre of the cream body, w x h its size. */
export function plank(scene: Phaser.Scene, x: number, y: number, w: number, h: number): Phaser.GameObjects.NineSlice | Phaser.GameObjects.Graphics {
  if (!hasKids(scene, PLANK.frame)) {
    const g = scene.add.graphics();
    g.fillStyle(INK.wood, 1).fillRoundedRect(x - w / 2, y - h / 2, w, h, h / 2);
    return g;
  }
  const bodyH = 130 - PLANK.t - PLANK.b;
  const s = h / bodyH;
  const fw = Math.max(PLANK.side * 2 + 2, w / s + PLANK.l + PLANK.r);
  const ns = scene.add.nineslice(x, y + ((PLANK.b - PLANK.t) / 2) * s, KG, PLANK.frame, fw, 130, PLANK.side, PLANK.side, 0, 0);
  ns.setScale(s);
  return ns;
}

/** A parchment registered with the layout audit. */
export function uiParchment(scene: Phaser.Scene, name: string, x: number, y: number, w: number, h: number, opts: ParchmentOpts = {}): Phaser.GameObjects.NineSlice | Phaser.GameObjects.Graphics {
  const p = parchment(scene, x, y, w, h, opts);
  return markUi(p, name, () => {
    const parent = p.parentContainer;
    const m = parent ? parent.getWorldTransformMatrix() : new Phaser.GameObjects.Components.TransformMatrix();
    return { x: m.tx + (x - w / 2) * m.a, y: m.ty + (y - h / 2) * m.d, w: w * m.a, h: h * m.d };
  });
}

/** Round button frames that already have the right icon painted in. */
export const PAINTED_ROUND: Record<string, string> = {
  'icon-music': 'round_music',
  'icon-music_disabled': 'round_music_off',
  'icon-sound': 'round_sound',
  'icon-sound_disabled': 'round_sound_off',
  'icon-play': 'round_play',
  'icon-cross': 'round_close',
  'icon-home': 'round_home',
  'icon-settings': 'round_settings',
  'icon-info': 'round_info',
  'icon-trophy': 'round_trophy',
  'icon-gift': 'round_gift',
};

/** Mushroom-house frame for a level: wooden door = new, pink magic door with spots = stars, boarded = locked. */
export function houseFrame(unlocked: boolean, stars: number): string {
  if (!unlocked) return 'house_5';
  return ['house_4', 'house_0', 'house_1', 'house_3'][Math.max(0, Math.min(3, stars))];
}

/** Screen / panel heading in the pack's painted red with a cream outline (readable, not spooky). */
export function heading(scene: Phaser.Scene, x: number, y: number, text: string, size: number): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, text, {
    fontFamily: FONT,
    fontSize: `${size}px`,
    fontStyle: 'bold',
    color: INK.red,
    stroke: INK.cream,
    strokeThickness: Math.max(4, Math.round(size * 0.14)),
    align: 'center',
  }).setOrigin(0.5);
  t.setShadow(0, Math.max(3, Math.round(size * 0.07)), INK.rim, 0, true, false);
  return t;
}
