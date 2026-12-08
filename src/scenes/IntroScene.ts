import Phaser from 'phaser';
import { COLORS } from '../config/GameConfig';
import { announce, reducedMotion, services } from '../systems/Services';
import { createBackdrop, menuNumbo, type Backdrop } from '../ui/Backdrop';
import { Button, MenuNav } from '../ui/Button';
import { bh, markUi, restartOnResize, view } from '../ui/layout';
import { hasKids, KG } from '../ui/kids';
import { darkTxt, uiPanel } from '../ui/text';
import { BTN, PALETTE, SPACE, TYPE } from '../ui/theme';

/** One short line per page; the pictures tell the rest of the story. */
export const STORY = [
  'Five magic stars light up Numberland!',
  'Whoosh! The wind blew the stars away!',
  'Help Numbo bring the stars home!',
];

/**
 * Short, skippable story: three animated pages.
 * Layout: Skip (top-left) and full screen (top-right, DOM) | story stage | a compact line of
 * text with the Next button beside it in its own action area at the bottom.
 */
export class IntroScene extends Phaser.Scene {
  private page = 0;
  private stage!: Phaser.GameObjects.Container;
  private text!: Phaser.GameObjects.Text;
  private next!: Button;
  private dots: (Phaser.GameObjects.Arc | Phaser.GameObjects.Image)[] = [];
  private backdrop!: Backdrop;
  private done = false;
  private castle?: Phaser.GameObjects.Image;

  constructor() {
    super('Intro');
  }

  create(data: { page?: number; resized?: boolean } = {}): void {
    this.page = data.page ?? 0;
    this.done = false;
    this.dots = [];
    restartOnResize(this, () => ({ page: this.page }));
    const v = view(this);

    // --- Bottom action area: [ story line ] [ Next ] ---------------------------------------
    const panelH = Math.max(96, bh(this, BTN.lg.h) + SPACE.sm);
    const rowY = v.bottom - panelH / 2;
    this.next = new Button(this, 0, rowY, "Let's go!", () => this.advance(), { height: bh(this, BTN.lg.h), minWidth: 250, color: 'green', fontSize: 34, icon: 'icon-arrow', ariaLabel: 'Next' });
    const avail = v.right - v.left;
    const panelW = Math.min(820, avail - this.next.bw - SPACE.lg);
    const groupW = panelW + SPACE.lg + this.next.bw;
    const x0 = v.cx - groupW / 2;
    this.next.x = x0 + panelW + SPACE.lg + this.next.bw / 2;
    const panelX = x0 + panelW / 2;

    // The ground sits just above the action area so characters are never hidden by it.
    const groundY = rowY - panelH / 2 - SPACE.md;
    this.backdrop = createBackdrop(this, 'castle', { groundY, decor: false });
    // Numbo's tree house (SunnyLand), where the number stars live.
    this.castle = this.textures.exists('sunny')
      ? this.add.image(v.cx + Math.min(260, v.w * 0.18), groundY + 6, 'sunny', 'prop_tree_house').setOrigin(0.5, 1).setScale(3).setDepth(-15)
      : undefined;

    uiPanel(this, 'story panel', panelX, rowY, panelW, panelH, { radius: 26 });
    this.text = darkTxt(this, panelX, rowY, '', TYPE.body + 2, { wrap: panelW - SPACE.lg * 2 });

    // --- Top bar: Skip (left), page dots (centre); full screen is the DOM button top-right ----
    const skip = new Button(this, 0, v.top + bh(this, BTN.sm.h) / 2, 'Skip', () => this.finish(), { height: bh(this, BTN.sm.h), color: 'grey', fontSize: 28, ariaLabel: 'Skip the story' });
    skip.x = v.left + skip.bw / 2;
    for (let i = 0; i < STORY.length; i++) {
      const dx = v.cx + (i - 1) * 32, dy = v.top + bh(this, BTN.sm.h) / 2;
      // Kids GUI page dots: gold = this page, red = other pages.
      this.dots.push(hasKids(this, 'dot_red') ? this.add.image(dx, dy, KG, 'dot_red').setDisplaySize(20, 20) : this.add.circle(dx, dy, 9, 0xffffff, 1).setStrokeStyle(3, COLORS.navy, 0.25));
    }
    markUi(this.add.zone(v.cx, v.top + bh(this, BTN.sm.h) / 2, 32 * 2 + 24, 24), 'page dots');

    this.stage = this.add.container(0, 0);
    const nav = new MenuNav(this, [this.next, skip]);
    nav.focus(0, false);
    this.input.on('pointerup', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => { if (!over.length) this.advance(); });
    this.showPage(!data.resized);
    if (!data.resized) this.cameras.main.fadeIn(300, 36, 51, 84);
  }

  private showPage(speak = true): void {
    this.stage.removeAll(true);
    const v = view(this);
    const line = STORY[this.page];
    this.text.setText(line);
    if (speak) announce(line);
    this.next.setText(this.page === STORY.length - 1 ? "Let's go!" : 'Next');
    this.dots.forEach((d, i) => {
      const on = i === this.page;
      if (d instanceof Phaser.GameObjects.Image) d.setFrame(on ? 'dot_gold' : 'dot_red').setDisplaySize(on ? 26 : 20, on ? 26 : 20);
      else d.setFillStyle(on ? COLORS.yellow : 0xffffff, 1).setRadius(on ? 11 : 9);
    });
    const motion = !reducedMotion();
    const ground = this.backdrop.groundY;
    // Stage: between the top bar and the ground.
    const top = v.top + bh(this, BTN.sm.h) + SPACE.lg;
    const skyMid = top + (ground - top) * 0.32;
    const castleX = this.castle?.x ?? v.cx;
    const starXs = (i: number) => castleX + (i - 2) * 96;
    const starY = (i: number) => skyMid + Math.abs(i - 2) * 26;

    if (this.page === 0) {
      // Five stars twinkle above the castle; Numbo waves from the meadow.
      for (let i = 0; i < 5; i++) {
        const s = this.add.image(starXs(i), starY(i), 'ui-star').setDisplaySize(76, 76);
        const glow = this.add.image(s.x, s.y, 'soft').setDisplaySize(150, 150).setTint(PALETTE.gold).setAlpha(0.55);
        this.stage.add([glow, s]);
        if (motion) {
          this.tweens.add({ targets: s, scale: s.scale * 1.12, duration: 700 + i * 90, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
          this.tweens.add({ targets: glow, alpha: 0.2, duration: 900 + i * 70, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
        }
      }
      const n = menuNumbo(this, v.cx - Math.min(300, v.w * 0.24), ground + 4, 1.15);
      this.stage.add(n);
      if (motion) this.tweens.add({ targets: n, angle: { from: -4, to: 4 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    } else if (this.page === 1) {
      // A gust of wind: grey clouds rush in and the stars tumble away.
      // A pixel eagle swoops through with the gust.
      if (this.textures.exists('sunny')) {
        const eagle = this.add.sprite(v.w * 0.3, top + 60, 'sunny', 'eagle_0').setScale(3).setFlipX(true);
        if (this.anims.exists('eagle-fly')) eagle.play('eagle-fly');
        this.stage.add(eagle);
        if (motion) this.tweens.add({ targets: eagle, x: v.w * 0.7, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.InOut', onYoyo: () => eagle.toggleFlipX(), onRepeat: () => eagle.toggleFlipX() });
      }
      for (let i = 0; i < 5; i++) {
        const s = this.add.image(starXs(i), starY(i), 'ui-star').setDisplaySize(76, 76);
        this.stage.add(s);
        const tx = i < 2 ? -120 - i * 60 : v.w + 80 + i * 40;
        if (motion) this.tweens.add({ targets: s, x: tx, y: top + i * 40, angle: 540, duration: 1600, delay: 200 + i * 120, ease: 'Cubic.In' });
        else s.setAlpha(0.35);
      }
      if (motion && this.textures.exists('spark')) {
        const wind = this.add.particles(0, 0, 'px', { x: { min: -40, max: 0 }, y: { min: top, max: ground - 40 }, speedX: { min: 700, max: 1100 }, lifespan: 1600, scaleX: { min: 6, max: 14 }, scaleY: 0.5, alpha: { start: 0.7, end: 0 }, frequency: 70 });
        this.stage.add(wind);
      }
      const n = menuNumbo(this, v.cx - Math.min(300, v.w * 0.24), ground + 4, 1.15);
      this.stage.add(n);
      if (motion) this.tweens.add({ targets: n, x: n.x - 24, angle: -8, duration: 260, yoyo: true, repeat: -1, repeatDelay: 500, ease: 'Sine.InOut' });
    } else {
      // Numbo cheers and sets off towards a shining star.
      const n = menuNumbo(this, v.cx - Math.min(300, v.w * 0.24), ground + 4, 1.25, 'numbo-cheer');
      this.stage.add(n);
      if (motion) this.tweens.add({ targets: n, y: n.y - 50, duration: 380, yoyo: true, repeat: -1, repeatDelay: 500, ease: 'Quad.Out' });
      const s = this.add.image(castleX, skyMid, 'ui-star').setDisplaySize(110, 110);
      const glow = this.add.image(s.x, s.y, 'soft').setDisplaySize(220, 220).setTint(PALETTE.gold).setAlpha(0.6);
      this.stage.add([glow, s]);
      if (motion) {
        this.tweens.add({ targets: s, angle: 360, duration: 5000, repeat: -1 });
        this.tweens.add({ targets: glow, scale: glow.scale * 1.2, alpha: 0.3, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      }
    }
  }

  private advance(): void {
    if (this.done) return;
    services.audio.play('sfx-select');
    if (this.page < STORY.length - 1) {
      this.page += 1;
      this.showPage();
    } else this.finish();
  }

  private finish(): void {
    if (this.done) return;
    this.done = true;
    services.progress.markIntroSeen();
    this.cameras.main.fadeOut(300, 36, 51, 84);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Game', { levelId: 1 }));
  }

  override update(time: number): void {
    this.backdrop.update(time);
  }
}
