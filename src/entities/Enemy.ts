import Phaser from 'phaser';
import { DEPTH, PIXEL, TILE } from '../config/GameConfig';
import type { EnemyType } from '../types/level';
import { AssetManager } from '../systems/AssetManager';

type CritterCfg = { anim: string; rest: string; speed: number; flyer: boolean; body: [number, number, number, number] };
// SunnyLand critters (frames face left), drawn at PIXEL.actor scale. Bodies are in native frame pixels.
const OPOSSUM = { anim: 'opossum-walk', rest: 'opossum_0', flyer: false, body: [20, 14, 6, 13] as [number, number, number, number] };
const EAGLE = { anim: 'eagle-fly', rest: 'eagle_0', flyer: true, body: [20, 18, 10, 12] as [number, number, number, number] };
const CONFIG: Record<EnemyType, CritterCfg> = {
  slime: { ...OPOSSUM, speed: 55 },
  snail: { ...OPOSSUM, speed: 35 },
  ladybug: { ...OPOSSUM, speed: 70 },
  mouse: { ...OPOSSUM, speed: 85 },
  worm: { ...OPOSSUM, speed: 40 },
  bee: { ...EAGLE, speed: 70 },
  fly: { ...EAGLE, speed: 60 },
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
    const f = AssetManager.frame(scene, 'sunny', cfg.rest);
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
    this.setScale(PIXEL.actor);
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

  /** Friendly defeat: a puff of SunnyLand smoke and the critter scurries off-screen (no violence). */
  hopAway(): void {
    if (this.defeated) return;
    this.defeated = true;
    this.body.enable = false;
    const scene = this.scene;
    if (scene.anims.exists('fx-pop')) {
      const puff = scene.add.sprite(this.x, this.y - this.displayHeight / 2, 'sunny', 'fx_pop_0').setScale(PIXEL.actor).setDepth(DEPTH.fx);
      puff.play('fx-pop');
      puff.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => puff.destroy());
    }
    scene.tweens.add({
      targets: this, scaleY: PIXEL.actor * 0.6, duration: 120, yoyo: true,
      onComplete: () => {
        scene.tweens.add({ targets: this, y: this.y - 80, alpha: 0, duration: 450, ease: 'Quad.Out', onComplete: () => this.destroy() });
      },
    });
  }
}
