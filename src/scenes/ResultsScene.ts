import Phaser from 'phaser';
import { COLORS } from '../config/GameConfig';
import { getLevel } from '../data/levels';
import { LEVEL_COUNT } from '../systems/ProgressManager';
import { announce, reducedMotion, services } from '../systems/Services';
import { createBackdrop, menuNumbo, type Backdrop } from '../ui/Backdrop';
import { Button, MenuNav } from '../ui/Button';
import { bh, markUi, restartOnResize, view } from '../ui/layout';
import { heading, INK } from '../ui/kids';
import { darkTxt, uiPanel } from '../ui/text';
import { BTN, SPACE, TYPE } from '../ui/theme';
import type { ResultsData } from './GameScene';

/** One short headline by result (the detailed reasons live in the stats rows). */
export function victoryMessage(stars: number): string {
  return stars >= 3 ? 'Amazing work, Numbo!' : stars === 2 ? 'Great work, Numbo!' : 'Well done, Numbo!';
}

/**
 * Level complete, with a clear hierarchy:
 *   title -> three equal star slots -> one message -> stats -> navigation.
 * Stats separate "maths challenges completed" from "answers right first try".
 * The SunnyLand fox (Numbo) celebrates beside the card; no floating extras.
 */
export class ResultsScene extends Phaser.Scene {
  private backdrop!: Backdrop;
  private busy = false;

  constructor() {
    super('Results');
  }

  create(d: ResultsData & { resized?: boolean }): void {
    this.busy = false;
    services.responsive.setMode('menu');
    services.touch.setVisible(false);
    const def = getLevel(d.levelId);
    this.backdrop = createBackdrop(this, def.theme, { decor: false });
    restartOnResize(this, () => d);
    const v = view(this);
    const cx = v.cx;
    const motion = !reducedMotion() && !d.resized;
    const message = victoryMessage(d.stars);

    const title = heading(this, cx, v.top + 34, 'Level Complete!', TYPE.title);
    markUi(title, 'title');

    // --- Navigation: Next level (primary) + Play again / Map (secondary), same height ----------
    const p = services.progress;
    const H = bh(this, BTN.md.h);
    const finale = d.levelId === LEVEL_COUNT || (p.allComplete() && !p.save.finaleSeen);
    let primary: Button | undefined;
    if (finale && p.allComplete()) primary = new Button(this, 0, 0, 'Bring the stars home!', () => this.go('Final'), { height: H, color: 'green', icon: 'icon-star', fontSize: 32, primary: true });
    else if (d.levelId < LEVEL_COUNT) primary = new Button(this, 0, 0, 'Next Level', () => this.go('Game', { levelId: d.levelId + 1 }), { height: H, minWidth: 280, color: 'green', icon: 'icon-arrow', fontSize: 32, primary: true });
    const again = new Button(this, 0, 0, 'Play Again', () => this.go('Game', { levelId: d.levelId }), { height: H, minWidth: 220, color: 'blue', icon: 'icon-arrow_rotate', fontSize: 28 });
    const map = new Button(this, 0, 0, 'Map', () => this.go('WorldMap', { focus: Math.min(LEVEL_COUNT, d.levelId + 1) }), { height: H, minWidth: 180, color: 'yellow', icon: 'icon-menu', fontSize: 28 });
    const secondary = [again, map];
    const rowW = (bs: Button[]) => bs.reduce((a, b) => a + b.bw, 0) + SPACE.lg * (bs.length - 1);
    const oneRow = primary ? [again, primary, map] : secondary;
    const twoRows = !!primary && rowW(oneRow) > v.right - v.left;
    const placeRow = (bs: Button[], y: number) => {
      let x = cx - rowW(bs) / 2;
      for (const b of bs) { b.setPosition(x + b.bw / 2, y); x += b.bw + SPACE.lg; }
    };
    let navTop: number;
    if (twoRows && primary) {
      const y2 = v.bottom - H / 2;
      const y1 = y2 - H - SPACE.sm;
      placeRow([primary], y1);
      placeRow(secondary, y2);
      navTop = y1 - H / 2;
    } else {
      placeRow(oneRow, v.bottom - H / 2);
      navTop = v.bottom - H;
    }
    const nav = new MenuNav(this, primary ? [primary, again, map] : secondary);
    nav.focus(0, false);

    // --- Result card (sized from its content, centred between title and buttons) ---------------
    // At least ~18 / 14 CSS px on phones (v.ratio = game px per CSS px).
    const phone = v.ratio > 1.4;
    const fs = { msg: Math.max(TYPE.body, Math.round(18 * v.ratio)), stat: Math.max(TYPE.small + 2, Math.round(14 * v.ratio)) };
    const starSize = Math.round(Math.min(92, Math.max(64, v.h * 0.1)));
    const statRows = [
      { icon: 'coin', label: 'Coins collected', value: `${d.coins} / ${d.totalCoins}` },
      { icon: 'check', label: 'Maths challenges completed', value: `${d.challenges} / ${d.challenges}` },
      { icon: 'star', label: 'Answers right first try', value: `${d.firstTry} / ${d.questions}` },
    ];
    const rowH = Math.round(fs.stat * 1.55);
    const padY = SPACE.md;
    const contentH = starSize + SPACE.sm + fs.msg * 1.3 + SPACE.sm + statRows.length * rowH + (d.unlockedNew && d.levelId < LEVEL_COUNT ? rowH : 0);
    const space = navTop - SPACE.md - (title.y + title.height / 2 + SPACE.sm);
    const cardH = Math.min(space, contentH + padY * 2);
    const maxCard = phone ? 760 : 620;
    const cardW = Math.min(maxCard, v.right - v.left - 2 * Math.max(SPACE.md, Math.min(220, (v.w - maxCard) / 2)));
    const cardTop = title.y + title.height / 2 + SPACE.sm + (space - cardH) / 2;
    const cy = cardTop + cardH / 2;
    uiPanel(this, 'result card', cx, cy, cardW, cardH, { radius: 28 });
    const k = Math.min(1, (cardH - padY * 2) / contentH);

    // Three equal star slots: gold when earned, muted when not.
    let y = cardTop + padY + (starSize * k) / 2;
    const gapX = starSize * k * 1.25;
    for (let i = 0; i < 3; i++) {
      const sx = cx + (i - 1) * gapX;
      const slot = this.add.image(sx, y, 'ui-star-outline').setDisplaySize(starSize * k, starSize * k).setTint(0xb89a74).setAlpha(0.8);
      markUi(slot, `star slot ${i + 1}`);
      if (i >= d.stars) continue;
      const star = this.add.image(sx, y, 'ui-star').setDisplaySize(starSize * k, starSize * k);
      if (motion) {
        const full = star.scale;
        star.setScale(0);
        this.tweens.add({
          targets: star, scale: full, delay: 350 + i * 380, duration: 380, ease: 'Back.Out',
          onStart: () => services.audio.play('sfx-correct', { rate: 1 + i * 0.12 }),
          onComplete: () => this.sparkle(sx, y),
        });
      }
    }
    y += (starSize * k) / 2 + SPACE.sm * k + (fs.msg * 1.3 * k) / 2;
    darkTxt(this, cx, y, message, Math.round(fs.msg * Math.max(0.85, k)), { color: INK.red });
    y += (fs.msg * 1.3 * k) / 2 + SPACE.sm * k;

    // Stats: icon, label (left), value (right).
    const left = cx - cardW / 2 + SPACE.xl, right = cx + cardW / 2 - SPACE.xl;
    const statFont = Math.round(fs.stat * Math.max(0.85, k));
    for (const r of statRows) {
      const ry = y + (rowH * k) / 2;
      if (r.icon === 'coin') this.add.image(left + 14, ry, 'sunny', 'coin_0').setScale(3 * Math.max(0.8, k));
      else this.add.image(left + 14, ry, r.icon === 'check' ? 'icon-checkmark' : 'icon-star').setDisplaySize(28 * k, 28 * k).setTint(r.icon === 'check' ? COLORS.green : 0xf2a516);
      darkTxt(this, left + 40, ry, r.label, statFont, { origin: [0, 0.5], bold: false, color: '#4a2a14' });
      darkTxt(this, right, ry, r.value, statFont, { origin: [1, 0.5], color: '#4a2a14' });
      y += rowH * k;
    }
    if (d.unlockedNew && d.levelId < LEVEL_COUNT) {
      darkTxt(this, cx, y + (rowH * k) / 2, `${getLevel(d.levelId + 1).name} is open!`, statFont, { color: '#1e8c3a' });
    }

    // Numbo (the fox) in its victory pose beside the card, on the ground.
    const side = (v.w - cardW) / 2;
    if (side > 120) {
      const fox = menuNumbo(this, cx - cardW / 2 - side / 2, this.backdrop.groundY + 4, 1, 'numbo-victory');
      if (motion) this.tweens.add({ targets: fox, y: fox.y - 40, duration: 340, yoyo: true, repeat: -1, repeatDelay: 500, ease: 'Quad.Out' });
    }

    if (!d.resized) {
      if (motion) this.time.delayedCall(300, () => this.confetti());
      services.audio.play('jingle-victory');
      announce(`Level complete! You earned ${d.stars} star${d.stars === 1 ? '' : 's'}. ${message}`);
      this.cameras.main.fadeIn(350, 255, 255, 255);
    }
  }

  /** Small burst of sparks when a star lands in its slot. */
  private sparkle(x: number, y: number): void {
    const e = this.add.particles(x, y, 'spark', {
      speed: { min: 60, max: 160 }, lifespan: 500, scale: { start: 0.6, end: 0 }, tint: [0xffe066, 0xffffff], quantity: 10, emitting: false,
    }).setDepth(40);
    e.explode(10);
    this.time.delayedCall(700, () => e.destroy());
  }

  private confetti(): void {
    const e = this.add.particles(0, -20, 'spark', {
      x: { min: 0, max: this.scale.width }, speedY: { min: 120, max: 260 }, speedX: { min: -40, max: 40 }, lifespan: 4000,
      scale: { min: 0.5, max: 1 }, rotate: { start: 0, end: 360 }, tint: [0xffc83d, 0x25c878, 0x367bf5, 0xff9345, 0xff7eb6], frequency: 60, quantity: 1,
    }).setDepth(50);
    this.time.delayedCall(2500, () => e.stop());
  }

  private go(scene: string, data: object = {}): void {
    if (this.busy) return;
    this.busy = true;
    this.cameras.main.fadeOut(250, 36, 51, 84);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(scene, data));
  }

  override update(time: number): void {
    this.backdrop.update(time);
  }
}
