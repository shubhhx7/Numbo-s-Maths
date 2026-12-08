import Phaser from 'phaser';
import { DEPTH, PIXEL } from '../config/GameConfig';
import { AssetManager } from '../systems/AssetManager';
import { reducedMotion } from '../systems/Services';

export type CollectibleKind = 'coin' | 'countCoin' | 'heart' | 'gem' | 'key' | 'star';

// SunnyLand-style pixel pickups, drawn at whole-number scales. `body` is the pickup radius x2 in screen px.
const FRAMES: Record<CollectibleKind, { frame: string; anim?: string; scale: number; body: number }> = {
  coin: { frame: 'coin_0', anim: 'px-coin-spin', scale: 3, body: 40 },
  countCoin: { frame: 'scoin_0', anim: 'px-scoin-spin', scale: 4, body: 44 },
  heart: { frame: 'cherry_0', anim: 'cherry-bob', scale: 3, body: 40 },
  gem: { frame: 'gem_0', anim: 'gem-spin', scale: 3, body: 40 },
  key: { frame: 'key', scale: 4, body: 44 },
  star: { frame: 'star', scale: 4, body: 56 },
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

  constructor(scene: Phaser.Scene, kind: CollectibleKind, id: string, x: number, y: number) {
    const cfg = FRAMES[kind];
    const f = AssetManager.frame(scene, 'sunny', cfg.frame);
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
    const r = cfg.body / 2 / cfg.scale;
    this.body.setCircle(r, this.width / 2 - r, this.height / 2 - r);
    this.setDepth(kind === 'star' ? DEPTH.items + 2 : DEPTH.items);
    // Pixel-art spin / bob animation, started at a random frame so neighbours are not in lockstep.
    if (cfg.anim && scene.anims.exists(cfg.anim)) {
      const n = scene.anims.get(cfg.anim).frames.length;
      this.play({ key: cfg.anim, startFrame: Math.floor(Math.random() * n) });
      if (reducedMotion()) this.anims.pause();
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
    const glow = this.getData('glow') as Phaser.GameObjects.Image | undefined;
    glow?.setVisible(false);
    const scene = this.scene;
    if (scene.anims.exists('fx-item')) {
      const fx = scene.add.sprite(this.x, this.y, 'sunny', 'fx_item_0').setScale(PIXEL.actor).setDepth(DEPTH.fx);
      fx.play('fx-item');
      fx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => fx.destroy());
    }
    scene.tweens.add({
      targets: this, y: this.y - 40, alpha: 0, duration: 260, ease: 'Quad.Out',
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
        const glow = this.getData('glow') as Phaser.GameObjects.Image | undefined;
        glow?.setVisible(true);
        if (!reducedMotion()) this.bobTween = this.scene.tweens.add({ targets: this, y: this.homeY - 6, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      },
    });
  }
}
