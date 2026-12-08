import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config/GameConfig';
import { AssetManager } from '../systems/AssetManager';
import { services } from '../systems/Services';
import { txt } from '../ui/text';

const MESSAGES = [
  'Counting the coins...',
  'Polishing the number stars...',
  'Waking up the friendly critters...',
  'Building number bridges...',
  'Drawing the maps...',
  'Tuning the music...',
];

/** Loading screen with a progress bar that Numbo walks along. */
export class LoadingScene extends Phaser.Scene {
  constructor() {
    super('Loading');
  }

  preload(): void {
    const cx = GAME_WIDTH / 2;
    const sky = this.add.graphics();
    sky.fillGradientStyle(0x5ec8f2, 0x5ec8f2, 0xbfeaff, 0xbfeaff, 1).fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    txt(this, cx, 190, "Numbo's", 64, { shadow: true });
    txt(this, cx, 262, 'Math Adventure', 84, { color: COLORS.yellowCss, shadow: true });

    const barW = 720, barH = 34, barY = 470;
    const bar = this.add.graphics();
    bar.fillStyle(COLORS.navy, 1).fillRoundedRect(cx - barW / 2 - 6, barY - barH / 2 - 6, barW + 12, barH + 12, 22);
    bar.fillStyle(0xffffff, 1).fillRoundedRect(cx - barW / 2, barY - barH / 2, barW, barH, 17);
    const fill = this.add.graphics();
    const numbo = this.add.sprite(cx - barW / 2, barY - barH / 2 - 4, 'characters', 'character_green_walk_a').setOrigin(0.5, 1).setScale(0.8);
    const star = this.add.image(cx + barW / 2 + 40, barY, 'ui-star').setDisplaySize(64, 64);
    this.tweens.add({ targets: star, angle: 360, duration: 4000, repeat: -1 });
    const pct = txt(this, cx, barY + 64, '0%', 30);
    const msg = txt(this, cx, barY + 112, MESSAGES[0], 28, { bold: false });
    let frame = 0;
    this.time.addEvent({ delay: 160, loop: true, callback: () => { frame ^= 1; numbo.setFrame(frame ? 'character_green_walk_b' : 'character_green_walk_a'); } });
    this.time.addEvent({ delay: 1300, loop: true, callback: () => msg.setText(MESSAGES[Math.floor(Math.random() * MESSAGES.length)]) });

    this.load.on(Phaser.Loader.Events.PROGRESS, (v: number) => {
      fill.clear();
      fill.fillStyle(COLORS.green, 1).fillRoundedRect(cx - barW / 2 + 4, barY - barH / 2 + 4, Math.max(26, (barW - 8) * v), barH - 8, 13);
      numbo.x = cx - barW / 2 + (barW - 20) * v + 10;
      pct.setText(`${Math.round(v * 100)}%`);
    });
    AssetManager.preload(this);
  }

  create(): void {
    AssetManager.createAnimations(this);
    AssetManager.createGeneratedTextures(this);
    const failed = AssetManager.failedKeys();
    if (failed.length) console.warn('[assets] using fallbacks for', failed.join(', '));
    const params = new URLSearchParams(window.location.search);
    const level = Number(params.get('level'));
    if (services.testMode && level >= 1 && level <= 5) {
      this.scene.start('Game', { levelId: level });
      return;
    }
    const target = services.testMode && params.get('scene') ? params.get('scene')! : 'MainMenu';
    this.time.delayedCall(services.testMode ? 0 : 250, () => this.scene.start(target));
  }
}
