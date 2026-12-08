import Phaser from 'phaser';
import { COLORS } from '../config/GameConfig';
import { AssetManager } from '../systems/AssetManager';
import { services } from '../systems/Services';
import { txt } from '../ui/text';
import { PALETTE, SPACE, TYPE } from '../ui/theme';

/** Loading screen: title and a progress bar that Numbo walks along (no reading needed). */
export class LoadingScene extends Phaser.Scene {
  constructor() {
    super('Loading');
  }

  preload(): void {
    const W = this.scale.width, H = this.scale.height;
    const cx = W / 2;
    const sky = this.add.graphics();
    sky.fillGradientStyle(PALETTE.skyTop, PALETTE.skyTop, PALETTE.skyBottom, PALETTE.skyBottom, 1).fillRect(0, 0, W, H);
    const titleY = H * 0.3;
    txt(this, cx, titleY - 44, "Numbo's", TYPE.title, { shadow: true });
    txt(this, cx, titleY + 36, 'Math Adventure', TYPE.display, { color: COLORS.yellowCss, shadow: true });

    const barW = Math.min(720, W * 0.56), barH = 36, barY = H * 0.66;
    const bar = this.add.graphics();
    // Wooden track with a cream groove (Kids GUI plank colours; the atlas is not loaded yet).
    bar.fillStyle(0x2d7a1d, 1).fillRoundedRect(cx - barW / 2 - 6, barY - barH / 2 - 2, barW + 12, barH + 10, (barH + 10) / 2);
    bar.fillStyle(0x6b3f1d, 1).fillRoundedRect(cx - barW / 2, barY - barH / 2, barW, barH, barH / 2);
    bar.fillStyle(0xf7d488, 1).fillRoundedRect(cx - barW / 2 + 4, barY - barH / 2 + 4, barW - 8, barH - 8, (barH - 8) / 2);
    const fill = this.add.graphics();
    const numbo = this.add.sprite(cx - barW / 2, barY - barH / 2 + 4, 'sunny', 'fox_run_0').setOrigin(0.5, 1).setScale(3);
    this.textures.get('sunny').setFilter(Phaser.Textures.FilterMode.NEAREST);
    const star = this.add.image(cx + barW / 2 + SPACE.lg + 24, barY, 'ui-star').setDisplaySize(64, 64);
    this.tweens.add({ targets: star, angle: 360, duration: 4000, repeat: -1 });
    const pct = txt(this, cx, barY + barH / 2 + SPACE.lg + 4, '0%', TYPE.small);
    let frame = 0;
    this.time.addEvent({ delay: 80, loop: true, callback: () => { frame = (frame + 1) % 6; numbo.setFrame(`fox_run_${frame}`); } });

    this.load.on(Phaser.Loader.Events.PROGRESS, (v: number) => {
      fill.clear();
      fill.fillStyle(0x53c94f, 1).fillRoundedRect(cx - barW / 2 + 5, barY - barH / 2 + 5, Math.max(26, (barW - 10) * v), barH - 10, (barH - 10) / 2);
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
