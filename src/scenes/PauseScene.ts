import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config/GameConfig';
import { getLevel } from '../data/levels';
import { announce, services } from '../systems/Services';
import { Button, MenuNav } from '../ui/Button';
import { darkTxt, drawPanel } from '../ui/text';
import type { GameScene } from './GameScene';
import { audioToggles } from './MainMenuScene';

/** Pause menu shown over the (paused) GameScene. Never resumes automatically. */
export class PauseScene extends Phaser.Scene {
  private levelId = 1;
  private closing = false;

  constructor() {
    super('Pause');
  }

  create(data: { levelId: number }): void {
    this.levelId = data.levelId;
    this.closing = false;
    services.touch.setVisible(false);
    services.touch.releaseAll();
    const cx = GAME_WIDTH / 2;
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLORS.navy, 0.6).setOrigin(0).setInteractive();
    const g = this.add.graphics();
    drawPanel(g, cx, GAME_HEIGHT / 2, 620, 620, { radius: 32 });
    darkTxt(this, cx, 76, 'Paused', 52);
    darkTxt(this, cx, 122, getLevel(this.levelId).name, 26, { bold: false });

    const resume = new Button(this, cx, 200, 'Keep playing', () => this.resume(), { width: 440, height: 88, color: 'green', icon: 'icon-play', fontSize: 36 });
    const checkpoint = new Button(this, cx, 300, 'Back to the flag', () => this.close((g) => g.restartFromCheckpoint()), { width: 440, height: 80, color: 'blue', icon: 'icon-arrow_rotate', fontSize: 30, ariaLabel: 'Restart from the last checkpoint flag' });
    const restart = new Button(this, cx, 392, 'Restart level', () => this.leave('Game', { levelId: this.levelId }), { width: 440, height: 80, color: 'blue', icon: 'icon-arrow_rotate', fontSize: 30 });
    const map = new Button(this, cx, 484, 'Choose level', () => this.leave('WorldMap', { focus: this.levelId }), { width: 440, height: 80, color: 'yellow', icon: 'icon-menu', fontSize: 30 });
    const toggles = audioToggles(this, cx - 50, 590);
    const nav = new MenuNav(this, [resume, checkpoint, restart, map, ...toggles]);
    nav.focus(0, false);

    const kb = this.input.keyboard;
    kb?.on('keydown-ESC', () => this.resume());
    kb?.on('keydown-P', () => this.resume());
    announce('Game paused. Choose keep playing to continue.');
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
