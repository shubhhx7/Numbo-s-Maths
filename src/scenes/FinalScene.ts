import Phaser from 'phaser';
import { COLORS } from '../config/GameConfig';
import { LEVEL_COUNT } from '../systems/ProgressManager';
import { announce, reducedMotion, services } from '../systems/Services';
import { createBackdrop, menuNumbo, type Backdrop } from '../ui/Backdrop';
import { Button, MenuNav } from '../ui/Button';
import { bh, markUi, restartOnResize, view } from '../ui/layout';
import { heading } from '../ui/kids';
import { darkTxt, txt, uiPanel } from '../ui/text';
import { BTN, PALETTE, SPACE, TYPE } from '../ui/theme';

/** The five number stars return to the sky, followed by a friendly learning summary. */
export class FinalScene extends Phaser.Scene {
  private backdrop!: Backdrop;
  private busy = false;

  constructor() {
    super('Final');
  }

  create(data: { resized?: boolean } = {}): void {
    this.busy = false;
    const p = services.progress;
    p.markFinaleSeen();
    services.responsive.setMode('menu');
    services.touch.setVisible(false);
    this.backdrop = createBackdrop(this, 'castle', { decor: false });
    restartOnResize(this, () => ({}));
    const v = view(this);
    const motion = !reducedMotion() && !data.resized;

    const title = heading(this, v.cx, v.top + 34, 'You did it, Numbo!', TYPE.title);
    markUi(title, 'title');

    // --- Right: learning summary card with buttons below it -----------------------------------
    const cardW = Math.min(780, (v.right - v.left) * 0.6);
    const cardX = v.right - cardW / 2;
    const fy = v.bottom - bh(this, BTN.lg.h) / 2;
    const cardTop = title.y + title.height / 2 + SPACE.md;
    const cardBottom = fy - bh(this, BTN.lg.h) / 2 - SPACE.lg;
    const cardH = cardBottom - cardTop;
    uiPanel(this, 'summary card', cardX, cardTop + cardH / 2, cardW, cardH, { radius: 30 });
    const sum = p.learningSummary();
    let y = cardTop + SPACE.lg + 20;
    darkTxt(this, cardX, y, 'Your maths', TYPE.heading - 4, { color: '#c8232f' });
    y += 20 + SPACE.md;
    const rows = sum.topics.slice(0, 6);
    const extra = (sum.strengths.length ? 1 : 0) + (sum.practise.length ? 1 : 0);
    const rowH = Math.min(44, (cardBottom - SPACE.lg - y - 40 * (1 + extra)) / Math.max(1, rows.length));
    const g = this.add.graphics();
    const x0 = cardX - cardW / 2 + SPACE.xl;
    const barW = Math.min(300, cardW - 2 * SPACE.xl - 300);
    const barX = cardX + cardW / 2 - SPACE.xl - 70 - barW;
    if (!rows.length) darkTxt(this, cardX, cardTop + cardH / 2, 'Play the levels to see your maths here!', TYPE.small, { bold: false, wrap: cardW - SPACE.xl * 2 });
    rows.forEach((t, i) => {
      const ry = y + rowH / 2 + i * rowH;
      const label = darkTxt(this, x0, ry, t.label, TYPE.small, { origin: [0, 0.5] });
      if (label.width > barX - x0 - SPACE.md) label.setScale((barX - x0 - SPACE.md) / label.width);
      g.fillStyle(0xe2c48a, 1).fillRoundedRect(barX, ry - 11, barW, 22, 11);
      g.fillStyle(t.accuracy >= 0.8 ? COLORS.green : t.accuracy >= 0.6 ? COLORS.yellow : COLORS.orange, 1)
        .fillRoundedRect(barX, ry - 11, Math.max(22, barW * t.accuracy), 22, 11);
      darkTxt(this, barX + barW + SPACE.sm, ry, `${t.firstTry}/${t.questions}`, TYPE.caption, { origin: [0, 0.5], bold: false });
    });
    y += Math.max(1, rows.length) * rowH + SPACE.sm + 18;
    if (rows.length) darkTxt(this, cardX, y, `${sum.questions} puzzles solved!`, TYPE.small);
    if (sum.strengths.length) { y += 36; darkTxt(this, cardX, y, `Super at: ${sum.strengths.slice(0, 3).join(', ')}`, TYPE.caption, { color: PALETTE.successCss, bold: false }); }
    if (sum.practise.length) { y += 32; darkTxt(this, cardX, y, `Keep practising: ${sum.practise.slice(0, 3).join(', ')}`, TYPE.caption, { color: PALETTE.orangeCss, bold: false }); }

    const again = new Button(this, 0, fy, 'Play again', () => this.go('WorldMap'), { height: bh(this, BTN.lg.h), color: 'green', icon: 'icon-menu', fontSize: 32, ariaLabel: 'Choose a level to play again' });
    const home = new Button(this, 0, fy, 'Home', () => this.go('MainMenu'), { height: bh(this, BTN.lg.h), minWidth: 200, color: 'blue', icon: 'icon-arrow', fontSize: 32, flipIcon: true });
    const total = again.bw + SPACE.lg + home.bw;
    again.x = cardX - total / 2 + again.bw / 2;
    home.x = again.x + again.bw / 2 + SPACE.lg + home.bw / 2;
    new MenuNav(this, [again, home]).focus(0, false);

    // --- Left: castle, the five stars in an arc above it, and a cheering Numbo ----------------
    const leftW = cardX - cardW / 2 - v.left;
    const castleX = v.left + leftW * 0.55;
    if (this.textures.exists('sunny')) this.add.image(castleX, this.backdrop.groundY + 6, 'sunny', 'prop_tree_house').setOrigin(0.5, 1).setScale(3).setDepth(-15);
    const arcY = cardTop + 70;
    const step = Math.min(64, (leftW - 80) / 5);
    for (let i = 0; i < LEVEL_COUNT; i++) {
      const tx = castleX + (i - 2) * step;
      const ty = arcY + Math.abs(i - 2) * 22;
      const s = this.add.image(motion ? v.cx : tx, motion ? v.h + 40 : ty, 'ui-star').setDisplaySize(56, 56);
      const label = txt(this, s.x, s.y + 2, String(i + 1), 22);
      if (motion) {
        this.tweens.add({ targets: [s, label], x: tx, y: ty, delay: 300 + i * 350, duration: 900, ease: 'Cubic.Out',
          onComplete: () => { services.audio.play('sfx-magic', { rate: 1 + i * 0.1 }); this.sparkle(tx, ty); } });
        this.tweens.add({ targets: s, angle: 360, delay: 300 + i * 350, duration: 900 });
      }
    }
    const numbo = menuNumbo(this, castleX - Math.min(150, leftW * 0.35), this.backdrop.groundY + 4, 1.1, 'numbo-cheer');
    if (!reducedMotion()) this.tweens.add({ targets: numbo, y: numbo.y - 60, duration: 380, yoyo: true, repeat: -1, repeatDelay: 200, ease: 'Quad.Out' });

    if (!data.resized) {
      services.audio.play('jingle-victory');
      announce(`You did it! All five number stars are home. You solved ${sum.questions} puzzles.`);
      this.cameras.main.fadeIn(500, 255, 255, 255);
    }
  }

  private sparkle(x: number, y: number): void {
    const e = this.add.particles(x, y, 'spark', { speed: { min: 60, max: 180 }, lifespan: 600, scale: { start: 0.7, end: 0 }, tint: [0xffd84d, 0xffffff], emitting: false });
    e.explode(10);
    this.time.delayedCall(800, () => e.destroy());
  }

  private go(scene: string): void {
    if (this.busy) return;
    this.busy = true;
    this.cameras.main.fadeOut(250, 36, 51, 84);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(scene));
  }

  override update(time: number): void {
    this.backdrop.update(time);
  }
}
