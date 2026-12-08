import Phaser from 'phaser';
import { COLORS, GAME_WIDTH } from '../config/GameConfig';
import { getLevel } from '../data/levels';
import { AssetManager } from '../systems/AssetManager';
import { LEVEL_COUNT } from '../systems/ProgressManager';
import { announce, reducedMotion, services } from '../systems/Services';
import { createBackdrop, menuNumbo, type Backdrop } from '../ui/Backdrop';
import { Button, MenuNav } from '../ui/Button';
import { darkTxt, drawPanel, txt } from '../ui/text';
import type { ResultsData } from './GameScene';

const MEDALS = ['medal-bronze', 'medal-silver', 'medal-gold'];

/** Level complete: story star restored, 1-3 performance stars with reasons, next steps. */
export class ResultsScene extends Phaser.Scene {
  private backdrop!: Backdrop;
  private busy = false;

  constructor() {
    super('Results');
  }

  create(d: ResultsData): void {
    this.busy = false;
    services.responsive.setMode('menu');
    services.touch.setVisible(false);
    const def = getLevel(d.levelId);
    this.backdrop = createBackdrop(this, def.theme, { decor: false });
    const cx = GAME_WIDTH / 2;
    const motion = !reducedMotion();

    txt(this, cx, 56, 'Level complete!', 58, { color: COLORS.yellowCss, shadow: true });
    txt(this, cx, 108, `Number star ${d.levelId} is back in the sky!`, 28);

    const g = this.add.graphics();
    drawPanel(g, cx, 362, 820, 412, { radius: 32, alpha: 0.97 });

    // Performance stars
    for (let i = 0; i < 3; i++) {
      const x = cx + (i - 1) * 120;
      const y = i === 1 ? 212 : 228;
      this.add.image(x, y, 'ui-star-outline').setDisplaySize(96, 96);
      if (i < d.stars) {
        const s = this.add.image(x, y, 'ui-star').setDisplaySize(96, 96);
        if (motion) {
          s.setScale(0);
          this.tweens.add({ targets: s, displayWidth: 96, displayHeight: 96, delay: 400 + i * 450, duration: 400, ease: 'Back.Out',
            onStart: () => services.audio.play('sfx-correct', { rate: 1 + i * 0.12 }) });
        }
      }
    }
    darkTxt(this, cx, 302, d.message, 30);

    // Reasons (always phrased positively)
    d.starReasons.forEach((r, i) => {
      const y = 352 + i * 44;
      const icon = r.earned ? 'icon-checkmark' : 'icon-star';
      this.add.image(cx - 330, y, icon).setDisplaySize(32, 32).setTint(r.earned ? COLORS.green : COLORS.orange);
      darkTxt(this, cx - 300, y, r.text, 24, { origin: [0, 0.5], bold: r.earned });
    });

    // Stats
    const coinF = AssetManager.frame(this, 'tiles', 'hud_coin');
    this.add.image(cx - 330, 500, coinF.key, coinF.frame).setScale(0.7);
    darkTxt(this, cx - 300, 500, `Coins ${d.coins} / ${d.totalCoins}`, 26, { origin: [0, 0.5] });
    darkTxt(this, cx + 40, 500, `Right first time: ${d.firstTry} / ${d.questions}`, 26, { origin: [0, 0.5] });

    if (d.stars > 0) {
      const medal = this.add.image(cx + 330, 222, MEDALS[d.stars - 1]).setScale(0.9);
      if (motion) this.tweens.add({ targets: medal, angle: { from: -12, to: 12 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    }

    const numbo = menuNumbo(this, 140, this.backdrop.groundY + 4, 1, 'numbo-cheer');
    if (motion) this.tweens.add({ targets: numbo, y: numbo.y - 50, duration: 360, yoyo: true, repeat: -1, repeatDelay: 300, ease: 'Quad.Out' });

    // Buttons
    const p = services.progress;
    const buttons: Button[] = [];
    const finale = d.levelId === LEVEL_COUNT || (p.allComplete() && !p.save.finaleSeen);
    if (finale && p.allComplete()) {
      buttons.push(new Button(this, cx, 630, 'Bring the stars home!', () => this.go('Final'), { width: 440, height: 90, color: 'green', icon: 'icon-star', fontSize: 34 }));
    } else if (d.levelId < LEVEL_COUNT) {
      buttons.push(new Button(this, cx, 630, 'Next level', () => this.go('Game', { levelId: d.levelId + 1 }), { width: 340, height: 90, color: 'green', icon: 'icon-arrow', fontSize: 38 }));
    }
    buttons.push(new Button(this, cx - 380, 630, 'Play again', () => this.go('Game', { levelId: d.levelId }), { width: 280, height: 80, color: 'blue', icon: 'icon-arrow_rotate', fontSize: 30 }));
    buttons.push(new Button(this, cx + 380, 630, 'Map', () => this.go('WorldMap', { focus: Math.min(LEVEL_COUNT, d.levelId + 1) }), { width: 240, height: 80, color: 'yellow', icon: 'icon-menu', fontSize: 30 }));
    const nav = new MenuNav(this, buttons);
    nav.focus(0, false);

    if (d.unlockedNew && d.levelId < LEVEL_COUNT) {
      const t = darkTxt(this, cx, 540, `New level unlocked: ${getLevel(d.levelId + 1).name}!`, 26, { color: '#1f8a4c' });
      if (motion) this.tweens.add({ targets: t, scale: { from: 0.8, to: 1.05 }, duration: 600, yoyo: true, repeat: -1 });
    } else {
      darkTxt(this, cx, 540, `Your best: ${p.level(d.levelId).bestStars} star${p.level(d.levelId).bestStars === 1 ? '' : 's'}`, 24, { bold: false });
    }

    if (motion) this.time.delayedCall(300, () => this.confetti());
    services.audio.play('jingle-victory');
    announce(`Level complete! You earned ${d.stars} star${d.stars === 1 ? '' : 's'}. ${d.message}`);
    this.cameras.main.fadeIn(350, 255, 255, 255);
  }

  private confetti(): void {
    const e = this.add.particles(0, -20, 'spark', {
      x: { min: 0, max: GAME_WIDTH }, speedY: { min: 120, max: 260 }, speedX: { min: -40, max: 40 }, lifespan: 4000,
      scale: { min: 0.5, max: 1 }, rotate: { start: 0, end: 360 }, tint: [0xffd84d, 0x7dffa0, 0x7cc8ff, 0xff9bd2], frequency: 60, quantity: 1,
    }).setDepth(50);
    this.time.delayedCall(2500, () => e.stop());
  }

  private go(scene: string, data: object = {}): void {
    if (this.busy) return;
    this.busy = true;
    this.cameras.main.fadeOut(250, 29, 43, 83);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(scene, data));
  }

  override update(time: number): void {
    this.backdrop.update(time);
  }
}
