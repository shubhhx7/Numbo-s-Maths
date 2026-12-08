import Phaser from 'phaser';
import { COLORS, GAME_WIDTH } from '../config/GameConfig';
import { LEVEL_COUNT } from '../systems/ProgressManager';
import { announce, reducedMotion, services } from '../systems/Services';
import { createBackdrop, menuNumbo, type Backdrop } from '../ui/Backdrop';
import { Button, MenuNav } from '../ui/Button';
import { darkTxt, drawPanel, txt } from '../ui/text';

/** The five number stars return to the sky, followed by a friendly learning summary. */
export class FinalScene extends Phaser.Scene {
  private backdrop!: Backdrop;
  private busy = false;

  constructor() {
    super('Final');
  }

  create(): void {
    this.busy = false;
    const p = services.progress;
    p.markFinaleSeen();
    services.responsive.setMode('menu');
    services.touch.setVisible(false);
    this.backdrop = createBackdrop(this, 'castle');
    const cx = GAME_WIDTH / 2;
    const motion = !reducedMotion();
    if (this.textures.exists('decor-castleSmall')) this.add.image(190, this.backdrop.groundY + 6, 'decor-castleSmall').setOrigin(0.5, 1).setScale(1.2).setDepth(-15);

    txt(this, cx, 50, 'You did it, Numbo!', 54, { color: COLORS.yellowCss, shadow: true });
    txt(this, cx, 98, 'All five number stars shine over Numberland again!', 26);

    // Stars fly into an arc above the castle.
    for (let i = 0; i < LEVEL_COUNT; i++) {
      const tx = 190 + (i - 2) * 64;
      const ty = 170 + Math.abs(i - 2) * 22;
      const s = this.add.image(motion ? cx : tx, motion ? 760 : ty, 'ui-star').setDisplaySize(58, 58);
      const label = txt(this, s.x, s.y + 2, String(i + 1), 22);
      if (motion) {
        this.tweens.add({ targets: [s, label], x: tx, y: ty, delay: 300 + i * 350, duration: 900, ease: 'Cubic.Out',
          onComplete: () => { services.audio.play('sfx-magic', { rate: 1 + i * 0.1 }); this.sparkle(tx, ty); } });
        this.tweens.add({ targets: s, angle: 360, delay: 300 + i * 350, duration: 900 });
      }
    }

    // Learning summary
    const sum = p.learningSummary();
    const g = this.add.graphics();
    drawPanel(g, cx + 140, 368, 820, 440, { radius: 30, alpha: 0.97 });
    darkTxt(this, cx + 140, 186, 'What you practised', 34);
    const rows = sum.topics.slice(0, 6);
    if (!rows.length) darkTxt(this, cx + 140, 330, 'Play the levels to see your maths skills here!', 26, { bold: false });
    rows.forEach((t, i) => {
      const y = 240 + i * 44;
      const x0 = cx - 240;
      darkTxt(this, x0, y, t.label, 24, { origin: [0, 0.5] });
      const barX = x0 + 300, barW = 300;
      g.fillStyle(0xe6ecf5, 1).fillRoundedRect(barX, y - 12, barW, 24, 12);
      g.fillStyle(t.accuracy >= 0.8 ? COLORS.green : t.accuracy >= 0.6 ? COLORS.yellow : COLORS.orange, 1)
        .fillRoundedRect(barX, y - 12, Math.max(24, barW * t.accuracy), 24, 12);
      darkTxt(this, barX + barW + 16, y, `${t.firstTry}/${t.questions}`, 22, { origin: [0, 0.5], bold: false });
    });
    const yInfo = 240 + Math.max(1, rows.length) * 44 + 14;
    darkTxt(this, cx + 140, yInfo, `${sum.questions} puzzles solved, ${sum.firstTry} right first time.`, 24);
    if (sum.strengths.length) darkTxt(this, cx + 140, yInfo + 36, `Super at: ${sum.strengths.slice(0, 3).join(', ')}`, 22, { color: '#1f8a4c', bold: false });
    if (sum.practise.length) darkTxt(this, cx + 140, yInfo + 68, `Keep practising: ${sum.practise.slice(0, 3).join(', ')}`, 22, { color: '#b65a00', bold: false });

    const numbo = menuNumbo(this, 330, this.backdrop.groundY + 4, 1.1, 'numbo-cheer');
    if (motion) this.tweens.add({ targets: numbo, y: numbo.y - 60, duration: 380, yoyo: true, repeat: -1, repeatDelay: 200, ease: 'Quad.Out' });

    const map = new Button(this, cx + 20, 650, 'Play again', () => this.go('WorldMap'), { width: 300, height: 84, color: 'green', icon: 'icon-menu', fontSize: 32, ariaLabel: 'Choose a level to play again' });
    const home = new Button(this, cx + 360, 650, 'Home', () => this.go('MainMenu'), { width: 240, height: 84, color: 'blue', icon: 'icon-arrow', fontSize: 32, flipIcon: true });
    new MenuNav(this, [map, home]).focus(0, false);

    services.audio.play('jingle-victory');
    announce(`You did it! All five number stars are home. You solved ${sum.questions} puzzles.`);
    this.cameras.main.fadeIn(500, 255, 255, 255);
  }

  private sparkle(x: number, y: number): void {
    const e = this.add.particles(x, y, 'spark', { speed: { min: 60, max: 180 }, lifespan: 600, scale: { start: 0.7, end: 0 }, tint: [0xffd84d, 0xffffff], emitting: false });
    e.explode(10);
    this.time.delayedCall(800, () => e.destroy());
  }

  private go(scene: string): void {
    if (this.busy) return;
    this.busy = true;
    this.cameras.main.fadeOut(250, 29, 43, 83);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(scene));
  }

  override update(time: number): void {
    this.backdrop.update(time);
  }
}
