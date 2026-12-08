import Phaser from 'phaser';
import { COLORS, GAME_WIDTH } from '../config/GameConfig';
import { THEMES } from '../config/themes';
import { LEVELS } from '../data/levels';
import { MENU_MUSIC } from '../systems/AudioManager';
import { LEVEL_COUNT } from '../systems/ProgressManager';
import { announce, reducedMotion, services } from '../systems/Services';
import { createBackdrop, menuNumbo, type Backdrop } from '../ui/Backdrop';
import { Button, MenuNav } from '../ui/Button';
import { darkTxt, drawPanel, txt } from '../ui/text';
import { nextLevelToPlay } from './MainMenuScene';

const NODES: [number, number][] = [[170, 470], [410, 330], [650, 460], [890, 320], [1110, 440]];
const SCENERY: Record<string, string> = {
  forest: 'decor-treePine', valley: 'decor-bushOrange1', cave: 'tile:torch', kingdom: 'decor-house1', castle: 'decor-castleSmallAlt',
};

/** Five levels on a winding path; levels unlock one after another and can always be replayed. */
export class WorldMapScene extends Phaser.Scene {
  private backdrop!: Backdrop;
  private busy = false;

  constructor() {
    super('WorldMap');
  }

  create(data: { focus?: number } = {}): void {
    this.busy = false;
    const p = services.progress;
    services.responsive.setMode('menu');
    services.touch.setVisible(false);
    this.backdrop = createBackdrop(this, 'valley', { decor: false });
    txt(this, GAME_WIDTH / 2, 56, 'Choose a level', 52, { shadow: true });
    const stars = p.storyStars();
    txt(this, GAME_WIDTH / 2, 108, `Number stars found: ${stars} / ${LEVEL_COUNT}`, 26, { bold: false });

    // Dotted path between nodes
    const path = this.add.graphics();
    for (let i = 0; i < NODES.length - 1; i++) {
      const [x1, y1] = NODES[i];
      const [x2, y2] = NODES[i + 1];
      const open = p.isUnlocked(i + 2);
      for (let t = 0.12; t < 0.9; t += 0.1) {
        const x = Phaser.Math.Linear(x1, x2, t);
        const y = Phaser.Math.Linear(y1, y2, t) - Math.sin(t * Math.PI) * 30;
        path.fillStyle(open ? 0xffffff : COLORS.navy, open ? 0.95 : 0.35).fillCircle(x, y, 7);
      }
    }

    const buttons: Button[] = [];
    const current = data.focus ?? nextLevelToPlay();
    LEVELS.forEach((def, i) => {
      const id = def.id;
      const [x, y] = NODES[i];
      const rec = p.level(id);
      const unlocked = p.isUnlocked(id);
      const theme = THEMES[def.theme];
      const scenery = SCENERY[def.theme];
      if (scenery?.startsWith('tile:')) {
        const torch = this.add.sprite(x - 82, y + 20, 'tiles', 'torch_on_a').setOrigin(0.5, 1);
        if (this.anims.exists('torch-burn')) torch.play('torch-burn');
      } else if (scenery && this.textures.exists(scenery)) {
        this.add.image(x - 86, y + 30, scenery).setOrigin(0.5, 1).setScale(0.6).setAlpha(unlocked ? 1 : 0.5);
      }
      const glow = this.add.circle(x, y, 70, theme.mapColor, unlocked ? 0.55 : 0.2);
      if (id === current && unlocked && !reducedMotion()) this.tweens.add({ targets: glow, scale: 1.18, alpha: 0.25, duration: 800, yoyo: true, repeat: -1 });
      const color = !unlocked ? 'grey' : rec.completed ? 'green' : 'yellow';
      const label = `Level ${id}: ${def.name}${unlocked ? '' : ' (locked)'}${rec.completed ? `, ${rec.bestStars} stars` : ''}`;
      const b = new Button(this, x, y, unlocked ? String(id) : '', () => this.play(id), { round: true, width: 110, height: 110, color, fontSize: 54, disabled: !unlocked, ariaLabel: label, icon: unlocked ? undefined : 'icon-lock' });
      if (!unlocked) b.setAlpha(0.85);
      buttons.push(b);
      // Name card
      const g = this.add.graphics();
      drawPanel(g, x, y + 98, 210, 70, { radius: 18, border: 4, alpha: unlocked ? 1 : 0.75 });
      darkTxt(this, x, y + 84, def.name, 22);
      for (let s = 0; s < 3; s++) {
        this.add.image(x + (s - 1) * 30, y + 114, s < rec.bestStars ? 'ui-star' : 'ui-star-outline').setDisplaySize(24, 24).setAlpha(unlocked ? 1 : 0.5);
      }
      if (rec.storyStar) {
        const big = this.add.image(x + 50, y - 50, 'ui-star').setDisplaySize(46, 46);
        txt(this, x + 50, y - 48, String(id), 18);
        if (!reducedMotion()) this.tweens.add({ targets: big, angle: { from: -10, to: 10 }, duration: 1200, yoyo: true, repeat: -1 });
      }
    });

    // Numbo waits at the next level to play
    const [nx, ny] = NODES[current - 1];
    const numbo = menuNumbo(this, nx + 72, ny + 40, 0.7);
    if (!reducedMotion()) this.tweens.add({ targets: numbo, y: numbo.y - 24, duration: 360, yoyo: true, repeat: -1, repeatDelay: 900, ease: 'Quad.Out' });

    const home = new Button(this, 110, 56, 'Home', () => this.go('MainMenu'), { width: 180, height: 72, color: 'blue', icon: 'icon-arrow', fontSize: 28, ariaLabel: 'Back to the main menu', flipIcon: true });
    const nav: Button[] = [...buttons, home];
    if (p.allComplete()) {
      const party = new Button(this, GAME_WIDTH / 2, 660, 'Celebrate!', () => this.go('Final'), { width: 300, height: 80, color: 'green', icon: 'icon-star', fontSize: 34 });
      nav.push(party);
    } else {
      txt(this, GAME_WIDTH / 2, 668, 'Finish a level to open the next one. You can replay any level for more stars!', 22, { bold: false });
    }
    const menu = new MenuNav(this, nav, 1);
    menu.focus(current - 1, false);
    services.audio.playMusic(MENU_MUSIC);
    announce(`Choose a level. ${stars} of ${LEVEL_COUNT} number stars found.`);
    this.cameras.main.fadeIn(250, 29, 43, 83);
  }

  private play(id: number): void {
    void services.responsive.enterFullscreenLandscape();
    this.go('Game', { levelId: id });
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
