import Phaser from 'phaser';
import { DEPTH } from '../config/GameConfig';
import { AssetManager } from '../systems/AssetManager';
import { reducedMotion } from '../systems/Services';

export type CollectibleKind = 'coin' | 'countCoin' | 'heart' | 'gem' | 'key' | 'star';

const FRAMES: Record<CollectibleKind, { frame: string; anim?: string; scale: number; body: number }> = {
  coin: { frame: 'coin_gold', anim: 'coin-spin', scale: 0.8, body: 36 },
  countCoin: { frame: 'coin_silver', anim: 'silver-spin', scale: 0.95, body: 40 },
  heart: { frame: 'heart', scale: 0.9, body: 36 },
  gem: { frame: 'gem_blue', scale: 0.8, body: 36 },
  key: { frame: 'key_yellow', scale: 0.9, body: 40 },
  star: { frame: 'star', scale: 2.0, body: 50 },
};

/**
 * Coins, challenge coins, hearts, gems, keys and the story star.
 * `collected` guards against duplicate rewards.
 */
export class Collectible extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;
  readonly kind: CollectibleKind;
  readonly itemId: string;
  readonly homeX: number;
  readonly homeY: number;
  collected = false;
  private bobTween?: Phaser.Tweens.Tween;
  private spinTween?: Phaser.Tweens.Tween;

  constructor(scene: Phaser.Scene, kind: CollectibleKind, id: string, x: number, y: number, frameOverride?: string) {
    const cfg = FRAMES[kind];
    const f = AssetManager.frame(scene, 'tiles', frameOverride ?? cfg.frame);
    super(scene, x, y, f.key, f.frame);
    this.kind = kind;
    this.itemId = id;
    this.homeX = x;
    this.homeY = y;
    scene.add.existing(this);
    scene.physics.add.existing(this, false);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.setScale(cfg.scale);
    this.body.setCircle(cfg.body / 2 / cfg.scale, (64 - cfg.body / cfg.scale) / 2, (64 - cfg.body / cfg.scale) / 2);
    this.setDepth(kind === 'star' ? DEPTH.items + 2 : DEPTH.items);
    // Smooth pseudo-3D spin (scaleX squash) instead of a two-frame flip, staggered per coin.
    if (cfg.anim && !reducedMotion()) {
      this.spinTween = scene.tweens.add({ targets: this, scaleX: cfg.scale * 0.2, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.InOut', delay: Math.random() * 1500, repeatDelay: 1400 + Math.random() * 600 });
    }
    if (!reducedMotion()) {
      this.bobTween = scene.tweens.add({ targets: this, y: y - (kind === 'star' ? 12 : 6), duration: kind === 'star' ? 900 : 700 + Math.random() * 300, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    }
    if (kind === 'countCoin') {
      const glow = scene.add.image(x, y, 'soft').setScale(2.2).setAlpha(0.45).setTint(0xbfe9ff).setDepth(DEPTH.items - 1);
      this.on('destroy', () => glow.destroy());
      this.setData('glow', glow);
    }
  }

  /** Animate collection. Returns false if it was already collected. */
  collect(onDone?: () => void): boolean {
    if (this.collected) return false;
    this.collected = true;
    this.body.enable = false;
    this.bobTween?.stop();
    this.spinTween?.pause();
    const glow = this.getData('glow') as Phaser.GameObjects.Image | undefined;
    glow?.setVisible(false);
    this.scene.tweens.add({
      targets: this, y: this.y - 50, alpha: 0, scale: this.scale * 1.4, duration: 300, ease: 'Quad.Out',
      onComplete: () => { this.setVisible(false); onDone?.(); },
    });
    return true;
  }

  /** Put a challenge coin back where it came from (counting challenge "put back"). */
  restore(fromX: number, fromY: number): void {
    this.collected = false;
    this.setVisible(true).setAlpha(1).setScale(FRAMES[this.kind].scale);
    this.setPosition(fromX, fromY);
    this.scene.tweens.add({
      targets: this, x: this.homeX, y: this.homeY, duration: 600, ease: 'Sine.InOut',
      onComplete: () => {
        this.body.enable = true;
        this.body.reset(this.homeX, this.homeY);
        this.spinTween?.resume();
        const glow = this.getData('glow') as Phaser.GameObjects.Image | undefined;
        glow?.setVisible(true);
        if (!reducedMotion()) this.bobTween = this.scene.tweens.add({ targets: this, y: this.homeY - 6, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      },
    });
  }
}
