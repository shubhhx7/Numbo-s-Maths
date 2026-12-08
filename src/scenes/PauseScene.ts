import Phaser from 'phaser';
import { COLORS } from '../config/GameConfig';
import { getLevel } from '../data/levels';
import { announce, services } from '../systems/Services';
import { Button, MenuNav } from '../ui/Button';
import { bh, restartOnResize, view } from '../ui/layout';
import { heading } from '../ui/kids';
import { uiPanel } from '../ui/text';
import { BTN, SPACE, TYPE } from '../ui/theme';
import type { GameScene } from './GameScene';
import { audioToggles } from './MainMenuScene';

/** Pause menu shown over the (paused) GameScene. Never resumes automatically. */
export class PauseScene extends Phaser.Scene {
  private levelId = 1;
  private closing = false;
  /** Covers the game and HUD (used by the layout audit). */
  readonly modal = true;

  constructor() {
    super('Pause');
  }

  create(data: { levelId: number; resized?: boolean }): void {
    this.levelId = data.levelId;
    this.closing = false;
    services.touch.setVisible(false);
    services.touch.releaseAll();
    restartOnResize(this, () => ({ levelId: this.levelId }));
    const v = view(this);
    this.add.rectangle(0, 0, v.w, v.h, COLORS.navy, 0.55).setOrigin(0).setInteractive();

    // Panel sized to its content and scaled down to fit short screens.
    const bw = 420, gap = SPACE.sm, pad = SPACE.lg;
    const rows = [bh(this, BTN.lg.h), bh(this, BTN.md.h), bh(this, BTN.md.h), bh(this, BTN.md.h), bh(this, BTN.icon) * 0.85];
    const titleH = 64;
    const contentH = titleH + SPACE.sm + rows.reduce((a, b) => a + b, 0) + gap * (rows.length - 1);
    const panelH = contentH + pad * 2;
    const panelW = bw + pad * 2 + SPACE.lg;
    const k = Math.min(1, (v.bottom - v.top) / panelH);
    const root = this.add.container(v.cx, v.cy).setScale(k);
    root.add(uiPanel(this, 'pause panel', 0, 0, panelW, panelH, { radius: 32 }));
    let y = -panelH / 2 + pad + titleH / 2;
    root.add(heading(this, 0, y, 'Paused', TYPE.title));
    y += titleH / 2 + SPACE.sm;
    const place = (h: number) => { const cy = y + h / 2; y += h + gap; return cy; };
    const resume = new Button(this, 0, place(rows[0]), 'Keep playing', () => this.resume(), { width: bw, height: rows[0], color: 'green', icon: 'icon-play', fontSize: 36 });
    const checkpoint = new Button(this, 0, place(rows[1]), 'Back to the flag', () => this.close((g) => g.restartFromCheckpoint()), { width: bw, height: rows[1], color: 'blue', icon: 'icon-arrow_rotate', fontSize: 30, ariaLabel: 'Restart from the last checkpoint flag' });
    const restart = new Button(this, 0, place(rows[2]), 'Restart level', () => this.leave('Game', { levelId: this.levelId }), { width: bw, height: rows[2], color: 'blue', icon: 'icon-arrow_rotate', fontSize: 30 });
    const map = new Button(this, 0, place(rows[3]), 'Choose level', () => this.leave('WorldMap', { focus: this.levelId }), { width: bw, height: rows[3], color: 'yellow', icon: 'icon-menu', fontSize: 30 });
    const ty = place(rows[4]);
    const toggles = audioToggles(this, -(rows[4] + SPACE.md) / 2, ty, rows[4] + SPACE.md, rows[4]);
    root.add([resume, checkpoint, restart, map, ...toggles]);
    const nav = new MenuNav(this, [resume, checkpoint, restart, map, ...toggles]);
    nav.focus(0, false);

    const kb = this.input.keyboard;
    kb?.on('keydown-ESC', () => this.resume());
    kb?.on('keydown-P', () => this.resume());
    if (!data.resized) announce(`Game paused. ${getLevel(this.levelId).name}. Choose keep playing to continue.`);
  }

  private game2(): GameScene {
    return this.scene.get('Game') as GameScene;
  }

  private resume(): void {
    this.close(() => undefined);
  }

  private close(after: (g: GameScene) => void): void {
    if (this.closing) return;
    this.closing = true;
    const g = this.game2();
    this.scene.stop();
    if (services.responsive.primaryCoarse || services.touch.touchUsed) services.touch.setVisible(true);
    g.resumeFromMenu();
    after(g);
  }

  private leave(target: string, data: object): void {
    if (this.closing) return;
    this.closing = true;
    this.scene.stop('HUD');
    this.scene.stop('Game');
    this.scene.start(target, data);
  }
}
