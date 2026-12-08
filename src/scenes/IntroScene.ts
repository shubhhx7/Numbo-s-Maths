import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/GameConfig';
import { announce, reducedMotion, services } from '../systems/Services';
import { createBackdrop, menuNumbo, type Backdrop } from '../ui/Backdrop';
import { Button, MenuNav } from '../ui/Button';
import { darkTxt, drawPanel } from '../ui/text';

const PAGES = [
  'In Numberland, five magic Number Stars shine above the castle. They keep every number bright and happy.',
  'One windy night, a big gust blew the stars far away! Now the numbers are getting all mixed up.',
  "Numbo the number explorer wants to bring them home. Solve the number puzzles to find all five stars!",
];

/** Short, skippable story: three illustrated cards. */
export class IntroScene extends Phaser.Scene {
  private page = 0;
  private stage!: Phaser.GameObjects.Container;
  private text!: Phaser.GameObjects.Text;
  private next!: Button;
  private backdrop!: Backdrop;
  private done = false;

  constructor() {
    super('Intro');
  }

  create(): void {
    this.page = 0;
    this.done = false;
    this.backdrop = createBackdrop(this, 'castle');
    if (this.textures.exists('decor-castleSmall')) this.add.image(GAME_WIDTH / 2, this.backdrop.groundY + 6, 'decor-castleSmall').setOrigin(0.5, 1).setScale(1.3).setDepth(-15);
    this.stage = this.add.container(0, 0);
    const g = this.add.graphics();
    drawPanel(g, GAME_WIDTH / 2, 560, 1000, 150, { alpha: 0.96, radius: 28 });
    this.text = darkTxt(this, GAME_WIDTH / 2, 560, '', 32, { wrap: 920 });
    // Top-left: the top-right corner is reserved for the DOM full-screen button.
    const skip = new Button(this, 130, 60, 'Skip', () => this.finish(), { width: 200, height: 76, color: 'grey', fontSize: 30, ariaLabel: 'Skip the story' });
    this.next = new Button(this, GAME_WIDTH / 2 + 400, 660, 'Next', () => this.advance(), { width: 220, height: 80, color: 'green', fontSize: 34, icon: 'icon-arrow' });
    const nav = new MenuNav(this, [this.next, skip]);
    nav.focus(0, false);
    this.input.on('pointerup', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => { if (!over.length) this.advance(); });
    this.showPage();
    this.cameras.main.fadeIn(300, 29, 43, 83);
  }

  private showPage(): void {
    this.stage.removeAll(true);
    this.text.setText(PAGES[this.page]);
    announce(PAGES[this.page]);
    this.next.setText(this.page === PAGES.length - 1 ? "Let's go!" : 'Next');
    const cx = GAME_WIDTH / 2;
    const motion = !reducedMotion();
    if (this.page === 0) {
      for (let i = 0; i < 5; i++) {
        const s = this.add.image(cx + (i - 2) * 120, 150 + Math.abs(i - 2) * 30, 'ui-star').setDisplaySize(84, 84);
        this.stage.add(s);
        if (motion) this.tweens.add({ targets: s, scale: s.scale * 1.12, duration: 700 + i * 90, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      }
    } else if (this.page === 1) {
      for (let i = 0; i < 5; i++) {
        const s = this.add.image(cx + (i - 2) * 120, 150 + Math.abs(i - 2) * 30, 'ui-star').setDisplaySize(84, 84);
        this.stage.add(s);
        const tx = i < 2 ? -120 - i * 60 : GAME_WIDTH + 80 + i * 40;
        if (motion) this.tweens.add({ targets: s, x: tx, y: 60 + i * 50, angle: 540, duration: 1600, delay: i * 120, ease: 'Cubic.In' });
        else s.setAlpha(0.35);
      }
      for (let i = 0; i < 3; i++) {
        if (!this.textures.exists(`decor-cloud${i + 1}`)) continue;
        const c = this.add.image(200 + i * 400, 120 + i * 40, `decor-cloud${i + 1}`).setScale(1.3).setTint(0xb8c4d9);
        this.stage.add(c);
        if (motion) this.tweens.add({ targets: c, x: c.x + 160, duration: 2400, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      }
    } else {
      const n = menuNumbo(this, cx - 260, this.backdrop.groundY + 4, 1.2, 'numbo-cheer');
      this.stage.add(n);
      if (motion) this.tweens.add({ targets: n, y: n.y - 50, duration: 380, yoyo: true, repeat: -1, repeatDelay: 500, ease: 'Quad.Out' });
      const s = this.add.image(cx + 260, 200, 'ui-star').setDisplaySize(110, 110);
      this.stage.add(s);
      if (motion) this.tweens.add({ targets: s, angle: 360, duration: 5000, repeat: -1 });
    }
  }

  private advance(): void {
    if (this.done) return;
    services.audio.play('sfx-select');
    if (this.page < PAGES.length - 1) {
      this.page += 1;
      this.showPage();
    } else this.finish();
  }

  private finish(): void {
    if (this.done) return;
    this.done = true;
    services.progress.markIntroSeen();
    this.cameras.main.fadeOut(300, 29, 43, 83);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Game', { levelId: 1 }));
  }

  override update(time: number): void {
    this.backdrop.update(time);
  }
}
