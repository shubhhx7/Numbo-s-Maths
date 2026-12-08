import Phaser from 'phaser';
import { EDGE } from './theme';

export interface Box { x: number; y: number; w: number; h: number }

export interface View {
  /** Full game size in game pixels (always covers the whole screen). */
  w: number;
  h: number;
  cx: number;
  cy: number;
  /** Safe content area: screen minus notches / system bars minus the edge margin. */
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Game pixels per CSS pixel. */
  ratio: number;
  /** Area used by the DOM pause / full-screen buttons (top-right), if shown. */
  corner: Box | null;
}

let safeProbe: HTMLElement | null = null;

/** Safe-area insets in CSS pixels (notches, home indicator). */
export function safeInsets(): { t: number; r: number; b: number; l: number } {
  if (typeof document === 'undefined') return { t: 0, r: 0, b: 0, l: 0 };
  if (!safeProbe) {
    safeProbe = document.createElement('div');
    safeProbe.className = 'safe-probe';
    document.body.appendChild(safeProbe);
  }
  const cs = getComputedStyle(safeProbe);
  const n = (v: string) => parseFloat(v) || 0;
  return { t: n(cs.paddingTop), r: n(cs.paddingRight), b: n(cs.paddingBottom), l: n(cs.paddingLeft) };
}

/** Convert a DOM element's box into game coordinates (null if hidden). */
export function domBox(scene: Phaser.Scene, el: Element | null): Box | null {
  if (!el || (el as HTMLElement).hidden || (el as HTMLElement).offsetParent === null) return null;
  const canvas = scene.game.canvas;
  const c = canvas.getBoundingClientRect();
  if (!c.width || !c.height) return null;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const sx = scene.scale.width / c.width, sy = scene.scale.height / c.height;
  return { x: (r.left - c.left) * sx, y: (r.top - c.top) * sy, w: r.width * sx, h: r.height * sy };
}

/** Layout frame for the current screen size. Never use fixed 1280x720 coordinates for UI. */
export function view(scene: Phaser.Scene): View {
  const w = scene.scale.width, h = scene.scale.height;
  const canvas = scene.game.canvas;
  const cw = canvas?.getBoundingClientRect().width || w;
  const ratio = w / cw;
  const s = safeInsets();
  let corner: Box | null = null;
  if (typeof document !== 'undefined') {
    const el = document.getElementById('corner-buttons');
    const visible = el && [...el.querySelectorAll('button')].some((b) => !(b as HTMLElement).hidden);
    if (visible) corner = domBox(scene, el);
  }
  return {
    w, h, cx: w / 2, cy: h / 2,
    left: s.l * ratio + EDGE,
    right: w - s.r * ratio - EDGE,
    top: s.t * ratio + EDGE,
    bottom: h - s.b * ratio - EDGE,
    ratio,
    corner,
  };
}

/** Boxes (game coordinates) of on-screen touch controls, when visible. */
export function touchBoxes(scene: Phaser.Scene): Box[] {
  if (typeof document === 'undefined') return [];
  const out: Box[] = [];
  for (const id of ['touch-move', 'touch-jump']) {
    const b = domBox(scene, document.getElementById(id));
    if (b) out.push(b);
  }
  return out;
}

/** Call fn when the game size changes (rotation, window resize, full screen). Cleaned up on shutdown. */
export function onResize(scene: Phaser.Scene, fn: (w: number, h: number) => void): void {
  let last = `${scene.scale.width}x${scene.scale.height}`;
  const handler = (size: Phaser.Structs.Size) => {
    const key = `${size.width}x${size.height}`;
    if (key === last) return;
    last = key;
    fn(size.width, size.height);
  };
  scene.scale.on(Phaser.Scale.Events.RESIZE, handler);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.scale.off(Phaser.Scale.Events.RESIZE, handler));
}

/**
 * Menu-style screens rebuild their layout from scratch when the size changes,
 * keeping their state through the returned data (no fade, no sound restart).
 */
export function restartOnResize(scene: Phaser.Scene, state: () => object): void {
  onResize(scene, () => {
    if (!scene.scene.isActive() && !scene.scene.isPaused()) return;
    scene.scene.restart({ ...state(), resized: true });
  });
}

// ---------------------------------------------------------------------------------------------
// Layout audit: UI elements register their boxes; QA (Playwright) asks for overlaps.
// ---------------------------------------------------------------------------------------------

/** Mark a game object as an independent UI element for the overlap audit. */
export function markUi<T extends Phaser.GameObjects.GameObject>(obj: T, name: string, box?: () => Box): T {
  obj.setData('ui', name);
  if (box) obj.setData('uiBox', box);
  return obj;
}

function worldVisible(o: Phaser.GameObjects.GameObject): boolean {
  let cur: Phaser.GameObjects.GameObject | null = o;
  while (cur) {
    const v = cur as unknown as { visible?: boolean; alpha?: number };
    if (v.visible === false || (v.alpha !== undefined && v.alpha < 0.05)) return false;
    cur = (cur as unknown as { parentContainer: Phaser.GameObjects.Container | null }).parentContainer;
  }
  return o.active;
}

function boxOf(o: Phaser.GameObjects.GameObject): Box | null {
  const custom = o.getData('uiBox') as (() => Box) | undefined;
  if (custom) return custom();
  const b = (o as unknown as { getBounds?: () => Phaser.Geom.Rectangle }).getBounds?.();
  return b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null;
}

function collect(list: Phaser.GameObjects.GameObject[], out: { name: string; box: Box }[]): void {
  for (const o of list) {
    if (!worldVisible(o)) continue;
    const name = o.getData?.('ui') as string | undefined;
    if (name) {
      const box = boxOf(o);
      if (box && box.w > 0 && box.h > 0) out.push({ name, box });
    }
    if (o instanceof Phaser.GameObjects.Container) collect(o.list, out);
  }
}

const inter = (a: Box, b: Box, tol = 1) => a.x + tol < b.x + b.w && b.x + tol < a.x + a.w && a.y + tol < b.y + b.h && b.y + tol < a.y + a.h;
const contains = (a: Box, b: Box, tol = 1) => b.x >= a.x - tol && b.y >= a.y - tol && b.x + b.w <= a.x + a.w + tol && b.y + b.h <= a.y + a.h + tol;

/** Find partial overlaps between UI elements, UI outside the screen, and UI under DOM controls. */
export function auditLayout(game: Phaser.Game): string[] {
  const problems: string[] = [];
  const scenes = game.scene.getScenes(true);
  const items: { name: string; box: Box }[] = [];
  // A modal scene (pause menu) intentionally covers everything below it.
  let first = 0;
  scenes.forEach((s, i) => { if ((s as unknown as { modal?: boolean }).modal) first = i; });
  for (const s of scenes.slice(first)) {
    if (s.scene.isPaused()) continue;
    collect(s.children.list, items);
  }
  const top = scenes[scenes.length - 1];
  const W = game.scale.width, H = game.scale.height;
  for (const it of items) {
    const b = it.box;
    if (b.x < -1 || b.y < -1 || b.x + b.w > W + 1 || b.y + b.h > H + 1) problems.push(`${it.name} off-screen`);
  }
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j];
      if (inter(a.box, b.box) && !contains(a.box, b.box) && !contains(b.box, a.box)) problems.push(`${a.name} overlaps ${b.name}`);
    }
  }
  if (top && typeof document !== 'undefined') {
    const dom: { name: string; box: Box | null }[] = [
      { name: 'DOM corner buttons', box: domBox(top, document.getElementById('corner-buttons')) },
      ...['touch-move', 'touch-jump'].map((id) => ({ name: `DOM ${id}`, box: domBox(top, document.getElementById(id)) })),
    ];
    for (const d of dom) {
      if (!d.box) continue;
      for (const it of items) if (inter(d.box, it.box, 2)) problems.push(`${it.name} under ${d.name}`);
    }
  }
  return problems;
}

/** Minimum button height (game px) so touch targets are at least 46 CSS px on phones and tablets. */
export function minTouch(scene: Phaser.Scene): number {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function' || !window.matchMedia('(any-pointer: coarse)').matches) return 0;
  const ch = scene.game.canvas?.getBoundingClientRect().height;
  // Capped: on letterboxed portrait screens (behind the rotate overlay) the ratio would be huge.
  return ch ? Math.min(110, Math.ceil((46 * scene.scale.height) / ch)) : 0;
}

/** Button height respecting the minimum touch size. */
export function bh(scene: Phaser.Scene, h: number): number {
  return Math.max(h, minTouch(scene));
}
