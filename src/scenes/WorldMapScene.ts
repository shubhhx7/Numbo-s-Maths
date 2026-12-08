import Phaser from 'phaser';
import { LEVELS } from '../data/levels';
import { MENU_MUSIC } from '../systems/AudioManager';
import { AssetManager } from '../systems/AssetManager';
import { LEVEL_COUNT } from '../systems/ProgressManager';
import { announce, reducedMotion, services } from '../systems/Services';
import { Button, MenuNav } from '../ui/Button';
import { heading } from '../ui/kids';
import { bh, markUi, restartOnResize, view, type View } from '../ui/layout';
import { LevelNode, measurePlate } from '../ui/LevelNode';
import { ensureMapArt, LANDMARKS, landmarkSize, paintGround } from '../ui/mapArt';
import { layoutMap, overlaps, type MapBox, type MapLayout } from '../ui/mapLayout';
import { darkTxt } from '../ui/text';
import { BTN, SPACE, TYPE } from '../ui/theme';
import { nextLevelToPlay } from './MainMenuScene';

/** Small SunnyLand props for the decorative clusters: [frame, width, height] in art pixels. */
const DECOR: [string, number, number][] = [['prop_bush', 46, 28], ['prop_rock', 28, 15], ['prop_shrooms', 16, 15]];

/**
 * World map: SunnyLand Adventure Trail. One connected island landscape (sky, sea, distant hills,
 * a rolling meadow) with a sandy trail that winds from the forest, down into the valley, up to
 * the cave, down to the village and up to the castle. Each level has a landmark standing on the
 * ground, its name plate and a round marker on the trail. Levels unlock one after another and
 * can always be replayed.
 *
 * The layout is computed from the safe area (see ui/mapLayout.ts), never from fixed coordinates,
 * and is rebuilt whenever the screen size changes or full screen is toggled.
 */
export class WorldMapScene extends Phaser.Scene {
  private busy = false;
  private far?: Phaser.GameObjects.TileSprite;
  private nodes: LevelNode[] = [];
  private layout?: MapLayout;
  private fox?: Phaser.GameObjects.Sprite;
  private foxAt = 1;
  private foxTween?: Phaser.Tweens.Tween;
  /** Pixel scale of the map art (whole number). */
  private s = 2;
  /** Layout problems found while building (empty when clean); read by the screenshot QA. */
  layoutIssues: string[] = [];

  constructor() {
    super('WorldMap');
  }

  create(data: { focus?: number; resized?: boolean } = {}): void {
    this.busy = false;
    this.nodes = [];
    this.layoutIssues = [];
    const p = services.progress;
    services.responsive.setMode('menu');
    services.touch.setVisible(false);
    const current = Math.max(1, Math.min(LEVEL_COUNT, data.focus ?? nextLevelToPlay()));
    this.foxAt = p.isUnlocked(current) ? current : nextLevelToPlay();
    restartOnResize(this, () => ({ focus: this.foxAt }));
    ensureMapArt(this);
    const v = view(this);
    const motion = !reducedMotion();

    // --- Header: Home (left), title and progress (centre); full screen (DOM) top-right --------
    const H = bh(this, BTN.sm.h);
    const home = new Button(this, 0, v.top + H / 2, 'Home', () => this.go('MainMenu'), { height: H, color: 'blue', icon: 'icon-arrow', fontSize: 28, ariaLabel: 'Back to the main menu', flipIcon: true });
    home.x = v.left + home.bw / 2;
    home.setDepth(200);
    const stars = p.storyStars();
    const titleSize = Math.round(Math.max(TYPE.title - 8, Math.min(TYPE.title, 24 * v.ratio)));
    const title = heading(this, v.cx, v.top + H / 2, 'Choose a level', titleSize).setDepth(200);
    markUi(title, 'title');
    const chipFont = Math.round(Math.max(TYPE.small, Math.min(30, 13 * v.ratio)));
    const chipH = Math.round(chipFont * 1.75), chipW = Math.round(chipFont * 5.6);
    // Progress chip beside the title when there is room, otherwise under it.
    const rightLimit = v.corner ? v.corner.x - SPACE.sm : v.right;
    const rowW = title.width + SPACE.md + chipW;
    const inRow = v.cx - rowW / 2 > home.x + home.bw / 2 + SPACE.md && v.cx + rowW / 2 < rightLimit;
    let chipX = v.cx, chipY = title.y + title.height / 2 + SPACE.xs + chipH / 2;
    if (inRow) {
      title.x = v.cx - rowW / 2 + title.width / 2;
      chipX = title.x + title.width / 2 + SPACE.md + chipW / 2;
      chipY = title.y;
    }
    const chip = this.add.container(chipX, chipY).setDepth(200);
    const cg = this.add.graphics();
    cg.fillStyle(0xfff6dc, 1).fillRoundedRect(-chipW / 2, -chipH / 2, chipW, chipH, chipH / 2);
    cg.lineStyle(3, 0x8a5a2b, 1).strokeRoundedRect(-chipW / 2, -chipH / 2, chipW, chipH, chipH / 2);
    const icon = chipH * 0.72;
    chip.add([cg, this.add.image(-chipW / 2 + chipH * 0.55, 0, 'ui-star').setDisplaySize(icon, icon), darkTxt(this, chipH * 0.3, 1, `${stars} / ${LEVEL_COUNT}`, chipFont, { color: '#4a2a14' })]);
    markUi(chip, 'stars chip', () => ({ x: chipX - chipW / 2, y: chipY - chipH / 2, w: chipW, h: chipH }));
    let headerBottom = Math.max(home.y + H / 2, title.y + title.height / 2, chipY + chipH / 2);

    // --- Footer: Celebrate (bottom centre) once every level is complete --------------------
    let reserve: MapBox | null = null;
    let party: Button | null = null;
    if (p.allComplete()) {
      const ph = bh(this, BTN.md.h);
      party = new Button(this, v.cx, v.bottom - ph / 2, 'Celebrate!', () => this.go('Final'), { height: ph, color: 'green', icon: 'icon-star', fontSize: 32 });
      party.setDepth(200);
      reserve = { x: v.cx - party.bw / 2 - SPACE.sm, y: v.bottom - ph - SPACE.sm, w: party.bw + SPACE.sm * 2, h: ph + SPACE.sm };
    }

    // --- Map layout: the biggest whole-number art scale that fits without overlaps ---------
    const nameFont = Math.round(Math.max(22, Math.min(32, 14 * v.ratio)));
    const span = v.right - v.left;
    const plate = measurePlate(this, LEVELS.map((l) => l.name), nameFont, span / LEVEL_COUNT - SPACE.md);
    const nodeD = bh(this, 84);
    const themes = LEVELS.map((l) => l.theme);
    const top = (layoutTop: number) => layoutTop + SPACE.xs;
    // The corner buttons only matter for the right-most landmark; include them in the header.
    if (v.corner) headerBottom = Math.max(headerBottom, Math.min(v.corner.y + v.corner.h, headerBottom + 40));
    const build = (k: number) => layoutMap({
      left: v.left, right: v.right, top: top(headerBottom), bottom: v.bottom, screenW: v.w, reserve,
      nodeD, labelW: plate.w, labelH: plate.h, gap: SPACE.xs + 2, pathR: this.pathR(k),
      landmarks: themes.map((t) => { const z = landmarkSize(t); return { w: z.w * k, h: z.h * k }; }),
      fox: { w: 22 * Math.max(2, k), h: 26 * Math.max(2, k) },
    });
    let chosen: MapLayout | null = null;
    for (const k of [3, 2, 1]) {
      const lay = build(k);
      if (!lay.issues.length) { chosen = lay; this.s = k; break; }
    }
    if (!chosen) { this.s = 2; chosen = build(2); }
    const layout = (this.layout = chosen!);
    const s = this.s;
    this.layoutIssues = [...layout.issues];

    // --- Background: sky, clouds and sea (SunnyLand), drawn hills, meadow and trail --------
    this.buildSky(v, layout.horizon, s);
    const props: { frame: string; x: number; y: number; w: number; h: number }[] = this.placeDecor(v, layout, headerBottom, reserve, s);
    const shadows: { x: number; y: number; rx: number }[] = [];
    const keepClear: MapBox[] = [];
    layout.nodes.forEach((n, i) => {
      const z = landmarkSize(themes[i]);
      shadows.push({ x: n.landmark.x + n.landmark.w / 2, y: n.landmark.y + n.landmark.h, rx: Math.min(n.landmark.w, z.w * s) * 0.42 });
      keepClear.push(n.label, n.marker, n.landmark, n.fox.box);
    });
    for (const d of props) shadows.push({ x: d.x, y: d.y, rx: d.w * 0.4 });
    if (reserve) keepClear.push(reserve);
    paintGround(this, 'map-ground', {
      layout, s, pathR: this.pathR(s), W: v.w, H: v.h, shadows, keepClear,
      open: (seg) => seg < 0 || p.isUnlocked(seg + 2),
    });
    this.add.image(0, 0, 'map-ground').setOrigin(0, 0).setScale(s).setDepth(-50);

    // --- Landmarks (standing on the ground line above each name plate) and decorations ------
    layout.nodes.forEach((n, i) => this.addLandmark(themes[i], n.landmark, s, p.isUnlocked(i + 1), motion));
    for (const d of props) {
      this.add.image(Math.round(d.x), Math.round(d.y), 'sunny', d.frame).setOrigin(0.5, 1).setScale(s).setDepth(d.y / 10);
    }

    // --- Level nodes ---------------------------------------------------------------------
    layout.nodes.forEach((n, i) => {
      const def = LEVELS[i];
      const rec = p.level(def.id);
      this.nodes.push(new LevelNode(this, {
        id: def.id, name: def.name, x: n.x, y: n.y, d: nodeD, plate: n.label, fontSize: nameFont,
        unlocked: p.isUnlocked(def.id), completed: rec.completed, stars: rec.bestStars, storyStar: rec.storyStar,
        current: def.id === current, motion, onSelect: () => this.play(def.id),
      }));
    });

    // --- Numbo waits beside the level to play; walks along when another level is chosen --
    const spot = layout.nodes[this.foxAt - 1].fox;
    const f = AssetManager.frame(this, 'sunny', 'fox_idle_0');
    this.fox = this.add.sprite(spot.x, spot.y + 3 * s, f.key, f.frame).setOrigin(0.5, 1).setScale(Math.max(2, s)).setDepth(150).setFlipX(!spot.flip);
    if (this.anims.exists('numbo-idle')) this.fox.play('numbo-idle');

    const nav: Button[] = [...this.nodes.map((n) => n.button), home];
    if (party) nav.push(party);
    const menu = new MenuNav(this, nav, 1);
    menu.focus(current - 1, false);
    services.audio.playMusic(MENU_MUSIC);
    if (!data.resized) {
      announce(`Choose a level. ${stars} of ${LEVEL_COUNT} number stars found.`);
      this.cameras.main.fadeIn(250, 36, 51, 84);
    }
  }

  /** Sky colour, then SunnyLand's clouds-and-sea layer with its sea line just above the meadow. */
  private buildSky(v: View, horizon: number, s: number): void {
    this.add.rectangle(0, 0, v.w, v.h, 0x47f3ff).setOrigin(0, 0).setDepth(-100);
    if (!this.textures.exists('sl-back')) return;
    // back.png: 384 x 240, sea line at row 113. 239 rows from texel 1 (no wrap seam on top).
    const seaY = horizon - 18 * s;
    const y = Math.round(seaY - 112 * s);
    this.far = this.add.tileSprite(0, y, Math.ceil(v.w / s) + 2, 239, 'sl-back').setOrigin(0, 0).setScale(s).setDepth(-90);
    this.far.tilePositionY = 1;
  }

  /** A landmark: its parts stand on the ground line at the bottom of `box`. */
  private addLandmark(theme: string, box: MapBox, s: number, open: boolean, motion: boolean): void {
    const z = landmarkSize(theme);
    const gx = box.x - z.minX * s; // ground point x (the composition's origin)
    const gy = box.y + box.h;
    for (const part of LANDMARKS[theme] ?? []) {
      const tex = part.key;
      if (!this.textures.exists(tex) || (part.frame && !this.textures.get(tex).has(part.frame))) continue;
      const img = this.add.sprite(Math.round(gx + part.dx * s), Math.round(gy - (part.up ?? 0) * s), tex, part.frame).setOrigin(0.5, 1);
      img.setScale(s * (part.px ?? 1)).setDepth(gy / 10 - (part.back ? 1 : 0));
      if (part.flip) img.setFlipX(true);
      if (part.anim && this.anims.exists(part.anim) && motion) img.play(part.anim);
      if (part.twinkle && motion) this.tweens.add({ targets: img, alpha: 0.45, duration: 700 + (part.dx & 7) * 90, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      if (!open) img.setAlpha(0.9);
    }
  }

  /**
   * A few small props in clusters on open meadow: beside the landmarks and in the foreground
   * corners, only where they touch nothing else. Small screens get fewer of them.
   */
  private placeDecor(v: View, layout: MapLayout, headerBottom: number, reserve: MapBox | null, s: number): { frame: string; x: number; y: number; w: number; h: number }[] {
    const blocked: MapBox[] = [{ x: 0, y: 0, w: v.w, h: headerBottom + SPACE.sm }];
    for (const n of layout.nodes) blocked.push(n.label, n.marker, n.landmark, n.fox.box);
    if (reserve) blocked.push(reserve);
    const r = this.pathR(s) + 4;
    for (let i = 0; i < layout.path.length; i += 3) blocked.push({ x: layout.path[i].x - r, y: layout.path[i].y - r, w: r * 2, h: r * 2 });
    const out: { frame: string; x: number; y: number; w: number; h: number }[] = [];
    const max = v.ratio > 1.4 ? 4 : 7;
    const tryPut = (frame: string, aw: number, ah: number, x: number, y: number): boolean => {
      if (out.length >= max) return false;
      const w = aw * s, h = ah * s;
      const box = { x: x - w / 2, y: y - h, w, h };
      if (y > v.h + 4 || y - h < layout.horizon - 4 || box.x < -w * 0.3 || box.x + w > v.w + w * 0.3) return false;
      if (blocked.some((b) => overlaps(box, b, -6))) return false;
      blocked.push(box);
      out.push({ frame, x, y, w, h });
      return true;
    };
    const [bush, rock, shrooms] = DECOR;
    const nodes = layout.nodes;
    // Beside landmarks, on their ground line.
    nodes.forEach((n, i) => {
      const gy = n.landmark.y + n.landmark.h;
      const pick = [bush, rock, shrooms][i % 3];
      tryPut(pick[0], pick[1], pick[2], n.landmark.x + n.landmark.w + (pick[1] * s) / 2 + 6, gy + 2) ||
        tryPut(pick[0], pick[1], pick[2], n.landmark.x - (pick[1] * s) / 2 - 6, gy + 2);
    });
    // Foreground: bushes and a rock in the lower corners, bushes under the hill levels.
    const bottom = v.h - 2;
    tryPut(bush[0], bush[1], bush[2], v.left + (bush[1] * s) / 2, bottom);
    tryPut(bush[0], bush[1], bush[2], v.right - (bush[1] * s) / 2, bottom);
    tryPut(rock[0], rock[1], rock[2], v.right - bush[1] * s - (rock[1] * s) / 2, bottom - 2);
    for (const n of nodes.filter((nd) => nd.high)) {
      tryPut(bush[0], bush[1], bush[2], n.x - n.marker.w, Math.min(bottom, n.y + n.marker.h * 1.6));
    }
    return out;
  }

  /** Numbo walks (hops) to another open level when it is chosen with the keyboard or pointer. */
  private moveFox(to: number): void {
    if (!this.fox || !this.layout || to === this.foxAt) return;
    const spot = this.layout.nodes[to - 1].fox;
    const s = this.s;
    this.foxAt = to;
    this.foxTween?.stop();
    const tx = spot.x, ty = spot.y + 3 * s;
    if (reducedMotion()) {
      this.fox.setPosition(tx, ty).setFlipX(!spot.flip);
      return;
    }
    const fx = this.fox.x, fy = this.fox.y;
    this.fox.setFlipX(tx < fx);
    if (this.anims.exists('numbo-run')) this.fox.play('numbo-run');
    const dist = Math.hypot(tx - fx, ty - fy);
    const state = { t: 0 };
    this.foxTween = this.tweens.add({
      targets: state, t: 1, duration: Math.min(900, 250 + dist * 1.1), ease: 'Sine.InOut',
      onUpdate: () => {
        const t = state.t;
        this.fox?.setPosition(Math.round(fx + (tx - fx) * t), Math.round(fy + (ty - fy) * t - Math.sin(t * Math.PI) * Math.min(60, dist * 0.15)));
      },
      onComplete: () => {
        if (!this.fox) return;
        this.fox.setFlipX(!spot.flip);
        if (this.anims.exists('numbo-idle')) this.fox.play('numbo-idle');
      },
    });
  }

  /** Trail half-width (game px) for an art scale. */
  private pathR(s: number): number {
    return Math.round(7 * Math.max(2, s));
  }

  private play(id: number): void {
    void services.responsive.enterFullscreenLandscape();
    this.go('Game', { levelId: id });
  }

  private go(scene: string, data: object = {}): void {
    if (this.busy) return;
    this.busy = true;
    this.cameras.main.fadeOut(250, 36, 51, 84);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(scene, data));
  }

  override update(time: number): void {
    if (this.far && !reducedMotion()) this.far.tilePositionX = Math.round(time * 0.004);
    // Follow the focused level marker (keyboard arrows or pointer hover).
    const focused = this.nodes.find((n) => n.button.focused);
    if (focused && focused.unlocked && !this.busy) this.moveFox(focused.id);
  }
}

