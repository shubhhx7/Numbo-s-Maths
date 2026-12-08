import Phaser from 'phaser';
import { COLORS, GAME_WIDTH } from '../config/GameConfig';
import { AssetManager } from '../systems/AssetManager';
import { announce, services } from '../systems/Services';
import { createBackdrop, type Backdrop } from '../ui/Backdrop';
import { Button, MenuNav } from '../ui/Button';
import { darkTxt, drawPanel, txt } from '../ui/text';

interface Card { icon: { atlas?: string; key: string }; title: string; touch: string; keys: string }

const CARDS: Card[] = [
  { icon: { atlas: 'characters', key: 'character_green_walk_a' }, title: 'Move', touch: 'Hold the arrow buttons', keys: 'Arrow keys or A / D' },
  { icon: { atlas: 'characters', key: 'character_green_jump' }, title: 'Jump', touch: 'Tap the jump button', keys: 'Space, W or Up' },
  { icon: { atlas: 'tiles', key: 'block_exclamation' }, title: 'Answer blocks', touch: 'Jump up and bump the right answer', keys: 'Bump it from below' },
  { icon: { atlas: 'tiles', key: 'coin_silver' }, title: 'Counting coins', touch: 'Collect exactly the number asked', keys: 'Too many? Use the blue -1 block' },
  { icon: { atlas: 'tiles', key: 'switch_yellow' }, title: 'Switches', touch: 'Jump onto the right number', keys: 'Land on it to choose' },
  { icon: { atlas: 'tiles', key: 'door_closed' }, title: 'Doors', touch: 'Walk into the right door', keys: 'Pick the correct path' },
];

/** Simple picture cards explaining the controls and puzzles. Also hosts the "start over" option for grown-ups. */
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
    const touch = services.responsive.isTouch;
    txt(this, GAME_WIDTH / 2, 50, 'How to play', 54, { shadow: true });
    CARDS.forEach((c, i) => {
      const col = i % 3, row = Math.floor(i / 3);
      const x = 240 + col * 400, y = 196 + row * 176;
      const g = this.add.graphics();
      drawPanel(g, x, y, 370, 160, { radius: 24 });
      const f = AssetManager.frame(this, c.icon.atlas ?? 'tiles', c.icon.key);
      this.add.image(x - 125, y, f.key, f.frame).setDisplaySize(88, 88);
      darkTxt(this, x + 50, y - 44, c.title, 30);
      darkTxt(this, x + 50, y + 4, touch ? c.touch : c.keys, 22, { bold: false, wrap: 230 });
      if (touch) darkTxt(this, x + 50, y + 50, c.keys, 18, { bold: false, wrap: 230, color: '#5a6b8c' });
    });
    const g = this.add.graphics();
    drawPanel(g, GAME_WIDTH / 2, 534, 1170, 96, { radius: 24, fill: 0xfffbe6 });
    darkTxt(this, GAME_WIDTH / 2, 516, 'Mistakes are fine! Try again and hints will help you. Find the number star to finish.', 24, { wrap: 1100 });
    darkTxt(this, GAME_WIDTH / 2, 556, touch ? 'Pause with the button at the top.' : 'Pause: P or Esc.   Hold R: back to the flag.   F: full screen.', 22, { bold: false });

    const back = new Button(this, GAME_WIDTH / 2, 650, 'Got it!', () => this.leave(), { width: 300, height: 86, color: 'green', icon: 'icon-checkmark', fontSize: 36 });
    const reset = new Button(this, GAME_WIDTH - 150, 650, 'Grown-ups: start over', () => this.askReset(), { width: 260, height: 64, color: 'grey', fontSize: 20, ariaLabel: 'For grown-ups: erase progress and start over' });
    this.nav = new MenuNav(this, [back, reset]);
    this.nav.focus(0, false);
    this.input.keyboard?.on('keydown-ESC', () => this.leave());
    announce('How to play. Move, jump, bump the right answer block, count coins, stand on switches and choose doors.');
  }

  private askReset(): void {
    if (this.confirm) return;
    const c = this.add.container(GAME_WIDTH / 2, 360).setDepth(100);
    const shade = this.add.rectangle(0, 0, GAME_WIDTH * 2, 1600, COLORS.navy, 0.6).setInteractive();
    const g = this.add.graphics();
    drawPanel(g, 0, 0, 640, 280, { radius: 28 });
    const t = darkTxt(this, 0, -70, 'Erase all stars and progress?', 32, { wrap: 580 });
    const yes = new Button(this, -150, 60, 'Erase', () => {
      services.progress.resetAll();
      announce('Progress erased.');
      this.scene.start('MainMenu');
    }, { width: 240, height: 80, color: 'red', fontSize: 30 });
    const no = new Button(this, 150, 60, 'Keep it', () => {
      dialogNav.destroy();
      c.destroy();
      this.confirm = undefined;
      if (this.nav) this.nav.enabled = true;
    }, { width: 240, height: 80, color: 'green', fontSize: 30 });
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
