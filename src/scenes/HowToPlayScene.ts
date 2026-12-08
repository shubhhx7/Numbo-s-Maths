import Phaser from 'phaser';
import { COLORS } from '../config/GameConfig';
import { AssetManager } from '../systems/AssetManager';
import { announce, services } from '../systems/Services';
import { createBackdrop, type Backdrop } from '../ui/Backdrop';
import { Button, MenuNav } from '../ui/Button';
import { bh, restartOnResize, view } from '../ui/layout';
import { heading } from '../ui/kids';
import { darkTxt, txt, uiPanel } from '../ui/text';
import { BTN, PALETTE, SPACE, TYPE } from '../ui/theme';

interface Card { icon: { atlas?: string; key: string }; title: string; touch: string; keys: string }

const CARDS: Card[] = [
  { icon: { atlas: 'sunny', key: 'fox_run_1' }, title: 'Move', touch: 'Hold the arrows', keys: 'Arrow keys or A / D' },
  { icon: { atlas: 'sunny', key: 'fox_jump_0' }, title: 'Jump', touch: 'Tap the jump button', keys: 'Space, W or Up' },
  { icon: { atlas: 'tiles', key: 'block_exclamation' }, title: 'Answer blocks', touch: 'Bump the right answer', keys: 'Bump the right answer' },
  { icon: { atlas: 'tiles', key: 'coin_silver' }, title: 'Coins', touch: 'Get just the number asked', keys: 'Get just the number asked' },
  { icon: { atlas: 'tiles', key: 'switch_yellow' }, title: 'Switches', touch: 'Land on the right number', keys: 'Land on the right number' },
  { icon: { atlas: 'sunny', key: 'k_door_full' }, title: 'Doors', touch: 'Walk into the right door', keys: 'Walk into the right door' },
];

/** Picture cards explaining the controls and puzzles. Also hosts the "start over" option for grown-ups. */
export class HowToPlayScene extends Phaser.Scene {
  private backdrop!: Backdrop;
  private confirm?: Phaser.GameObjects.Container;
  private nav?: MenuNav;

  constructor() {
    super('HowToPlay');
  }

  create(): void {
    this.confirm = undefined;
    this.backdrop = createBackdrop(this, 'forest', { decor: false });
    restartOnResize(this, () => ({}));
    const v = view(this);
    const touch = services.responsive.isTouch;

    const title = heading(this, v.cx, v.top + 30, 'How to play', TYPE.title);

    // Footer: [Got it!] centred, grown-up reset at the right edge.
    const fy = v.bottom - bh(this, BTN.lg.h) / 2;
    const back = new Button(this, v.cx, fy, 'Got it!', () => this.leave(), { height: bh(this, BTN.lg.h), minWidth: 260, color: 'green', icon: 'icon-checkmark', fontSize: 36 });
    const reset = new Button(this, 0, fy, 'Start over', () => this.askReset(), { height: bh(this, BTN.sm.h) - 4, color: 'grey', fontSize: 22, icon: 'icon-arrow_rotate', ariaLabel: 'For grown-ups: erase progress and start over' });
    reset.x = v.right - reset.bw / 2;
    if (reset.x - reset.bw / 2 < back.x + back.bw / 2 + SPACE.md) back.x = Math.max(v.left + back.bw / 2, reset.x - reset.bw / 2 - SPACE.md - back.bw / 2);

    const noteY = fy - bh(this, BTN.lg.h) / 2 - SPACE.md - 14;
    txt(this, v.cx, noteY, touch ? 'Mistakes are OK. Hints will help!' : 'Mistakes are OK!   Pause: P   Full screen: F', TYPE.small, { bold: false });

    // Card grid fills the space between the title and the note.
    const gridTop = title.y + title.height / 2 + SPACE.md;
    const gridBottom = noteY - 14 - SPACE.md;
    const gap = SPACE.md;
    const avail = v.right - v.left;
    const cardW = Math.min(390, (avail - gap * 2) / 3);
    const cardH = Math.min(180, (gridBottom - gridTop - gap) / 2);
    const gridW = cardW * 3 + gap * 2;
    const gx = v.cx - gridW / 2;
    const gy = gridTop + Math.max(0, (gridBottom - gridTop - (cardH * 2 + gap)) / 2);
    const iconSize = Math.min(88, cardH * 0.55);
    CARDS.forEach((c, i) => {
      const col = i % 3, row = Math.floor(i / 3);
      const x = gx + col * (cardW + gap) + cardW / 2;
      const y = gy + row * (cardH + gap) + cardH / 2;
      uiPanel(this, `card ${c.title}`, x, y, cardW, cardH, { radius: 24 });
      const left = x - cardW / 2 + SPACE.md;
      const f = AssetManager.frame(this, c.icon.atlas ?? 'tiles', c.icon.key);
      const img = this.add.image(left + iconSize / 2, y, f.key, f.frame);
      // Pixel art: largest whole-number scale that fits.
      img.setScale(Math.max(1, Math.floor(iconSize / Math.max(img.width, img.height))) || iconSize / Math.max(img.width, img.height));
      if (img.width * img.scale > iconSize * 1.01) img.setScale(iconSize / Math.max(img.width, img.height));
      const tx = left + iconSize + SPACE.md;
      const textW = x + cardW / 2 - SPACE.md - tx;
      const t1 = darkTxt(this, tx, y - 6, c.title, Math.round(Math.min(30, cardH * 0.18)), { origin: [0, 1], color: '#c8232f' });
      if (t1.width > textW) t1.setScale(textW / t1.width);
      darkTxt(this, tx, y + 4, touch ? c.touch : c.keys, Math.round(Math.min(23, cardH * 0.14)), { origin: [0, 0], bold: false, wrap: textW, align: 'left', color: PALETTE.inkSoftCss });
    });

    this.nav = new MenuNav(this, [back, reset]);
    this.nav.focus(0, false);
    this.input.keyboard?.on('keydown-ESC', () => this.leave());
    announce('How to play. Move, jump, bump the right answer block, count coins, stand on switches and choose doors.');
  }

  private askReset(): void {
    if (this.confirm) return;
    const v = view(this);
    const c = this.add.container(v.cx, v.cy).setDepth(100);
    const shade = this.add.rectangle(0, 0, v.w * 2, v.h * 2, COLORS.navy, 0.6).setInteractive();
    const w = Math.min(640, v.right - v.left), h = 280;
    const g = uiPanel(this, 'reset dialog', 0, 0, w, h, { radius: 28 });
    const t = darkTxt(this, 0, -60, 'Erase all stars and progress?', TYPE.body, { wrap: w - SPACE.xl });
    const yes = new Button(this, -w / 4, 60, 'Erase', () => {
      services.progress.resetAll();
      announce('Progress erased.');
      this.scene.start('MainMenu');
    }, { width: w / 2 - SPACE.lg, height: bh(this, BTN.md.h), color: 'red', fontSize: 30 });
    const no = new Button(this, w / 4, 60, 'Keep it', () => {
      dialogNav.destroy();
      c.destroy();
      this.confirm = undefined;
      if (this.nav) this.nav.enabled = true;
    }, { width: w / 2 - SPACE.lg, height: bh(this, BTN.md.h), color: 'green', fontSize: 30 });
    c.add([shade, g, t, yes, no]);
    this.confirm = c;
    if (this.nav) this.nav.enabled = false;
    const dialogNav = new MenuNav(this, [no, yes]);
    dialogNav.focus(0, false);
  }

  private leave(): void {
    this.scene.start('MainMenu');
  }

  override update(time: number): void {
    this.backdrop.update(time);
  }
}
