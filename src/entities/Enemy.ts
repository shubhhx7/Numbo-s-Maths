import Phaser from 'phaser';
import { DEPTH, TILE } from '../config/GameConfig';
import type { EnemyType } from '../types/level';
import { AssetManager } from '../systems/AssetManager';

const CONFIG: Record<EnemyType, { anim: string; rest: string; flat?: string; speed: number; flyer: boolean; body: [number, number, number, number] }> = {
  slime: { anim: 'slime-walk', rest: 'slime_normal_rest', flat: 'slime_normal_flat', speed: 55, flyer: false, body: [48, 36, 8, 28] },
  snail: { anim: 'snail-walk', rest: 'snail_rest', flat: 'snail_shell', speed: 35, flyer: false, body: [52, 44, 6, 20] },
  ladybug: { anim: 'ladybug-walk', rest: 'ladybug_rest', speed: 70, flyer: false, body: [52, 42, 6, 22] },
  mouse: { anim: 'mouse-walk', rest: 'mouse_rest', speed: 85, flyer: false, body: [52, 38, 6, 26] },
  worm: { anim: 'worm-move', rest: 'worm_normal_rest', speed: 40, flyer: false, body: [52, 30, 6, 34] },
  bee: { anim: 'bee-fly', rest: 'bee_rest', speed: 70, flyer: true, body: [46, 40, 9, 12] },
  fly: { anim: 'fly-fly', rest: 'fly_rest', speed: 60, flyer: true, body: [44, 44, 10, 10] },
};

/**
 * Friendly critters. Walkers patrol and turn around at the edges of their platform;
 * flyers drift in a gentle wave. Hopping on them makes them happily hop away.
 */
export class Enemy extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;
  readonly kind: EnemyType;
  readonly flyer: boolean;
  private minX: number;
  private maxX: number;
  private speed: number;
  private baseY: number;
  private t = Math.random() * Math.PI * 2;
  defeated = false;

  constructor(scene: Phaser.Scene, kind: EnemyType, x: number, y: number, minC: number, maxC: number) {
    const cfg = CONFIG[kind];
    const f = AssetManager.frame(scene, 'enemies', cfg.rest);
    super(scene, x, y, f.key, f.frame);
    this.kind = kind;
    this.flyer = cfg.flyer;
    this.speed = cfg.speed;
    this.minX = minC * TILE + TILE / 2;
    this.maxX = maxC * TILE + TILE / 2;
    this.baseY = y;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.enemies);
    this.setOrigin(0.5, 1);
    const [w, h, ox, oy] = cfg.body;
    this.body.setSize(w, h).setOffset(ox, oy);
    this.body.setAllowGravity(!cfg.flyer);
    if (scene.anims.exists(cfg.anim)) this.play(cfg.anim);
    this.body.setVelocityX(-this.speed);
  }

  override update(dtMs: number): void {
    if (this.defeated) return;
    const body = this.body;
    if (this.x <= this.minX && body.velocity.x <= 0) body.setVelocityX(this.speed);
    else if (this.x >= this.maxX && body.velocity.x >= 0) body.setVelocityX(-this.speed);
    else if (Math.abs(body.velocity.x) < 1) body.setVelocityX(this.speed * (Math.random() < 0.5 ? -1 : 1));
    if (body.blocked.left) body.setVelocityX(this.speed);
    if (body.blocked.right) body.setVelocityX(-this.speed);
    this.setFlipX(body.velocity.x > 0);
    if (this.flyer) {
      this.t += dtMs / 1000;
      body.setVelocityY(Math.cos(this.t * 2) * 40);
      if (Math.abs(this.y - this.baseY) > 40) body.setVelocityY((this.baseY - this.y) * 2);
    }
  }

  /** Friendly defeat: squish, sparkle and hop off-screen (no violence). */
  hopAway(): void {
    if (this.defeated) return;
    this.defeated = true;
    this.body.enable = false;
    const flat = CONFIG[this.kind].flat;
    this.anims.stop();
    if (flat && this.scene.textures.get('enemies').has(flat)) this.setFrame(flat);
    this.scene.tweens.add({
      targets: this, scaleY: 0.6, duration: 120, yoyo: true,
      onComplete: () => {
        this.scene.tweens.add({ targets: this, y: this.y - 80, alpha: 0, angle: this.flipX ? 30 : -30, duration: 500, ease: 'Quad.Out', onComplete: () => this.destroy() });
      },
    });
  }
}
