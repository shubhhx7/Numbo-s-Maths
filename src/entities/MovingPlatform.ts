import Phaser from 'phaser';
import { DEPTH, TILE } from '../config/GameConfig';
import { AssetManager } from '../systems/AssetManager';

/**
 * A two-tile cloud platform that moves back and forth (horizontally or vertically).
 * Moves with velocity on an immovable body so Arcade friction carries the rider.
 */
export class MovingPlatform extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;
  private axis: 'x' | 'y';
  private min: number;
  private max: number;
  private speed: number;
  private partner: Phaser.GameObjects.Image;
  private pauseUntil = 0;
  private resume: { vx: number; vy: number } | null = null;

  constructor(scene: Phaser.Scene, terrain: string, axis: 'x' | 'y', fromC: number, toC: number, fromR: number, toR: number) {
    const left = AssetManager.frame(scene, 'tiles', `terrain_${terrain}_cloud_left`);
    const x0 = fromC * TILE + TILE / 2;
    const y0 = fromR * TILE + TILE / 2;
    super(scene, x0, y0, left.key, left.frame);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.tiles + 1);
    const right = AssetManager.frame(scene, 'tiles', `terrain_${terrain}_cloud_right`);
    this.partner = scene.add.image(x0 + TILE, y0, right.key, right.frame).setDepth(DEPTH.tiles + 1);
    this.axis = axis;
    this.speed = axis === 'x' ? 90 : 75;
    if (axis === 'x') { this.min = x0; this.max = toC * TILE + TILE / 2; }
    else { this.min = Math.min(y0, toR * TILE + TILE / 2); this.max = Math.max(y0, toR * TILE + TILE / 2); }
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.pushable = false;
    // Body covers both tiles; top 40px is the walkable surface.
    this.body.setSize(TILE * 2, 40).setOffset(0, 0);
    this.body.checkCollision.down = false;
    this.body.checkCollision.left = false;
    this.body.checkCollision.right = false;
    this.body.friction.set(1, 0);
    if (axis === 'x') this.body.setVelocityX(this.speed);
    else this.body.setVelocityY(-this.speed);
  }

  override update(time: number): void {
    const b = this.body;
    if (time < this.pauseUntil) {
      b.setVelocity(0, 0);
    } else if (this.resume) {
      // Pause over: head back the other way (decided when the end was reached, so no re-trigger).
      b.setVelocity(this.resume.vx, this.resume.vy);
      this.resume = null;
    } else if (this.axis === 'x') {
      if (this.x >= this.max && b.velocity.x > 0) this.turn(time, -this.speed, 0);
      else if (this.x <= this.min && b.velocity.x < 0) this.turn(time, this.speed, 0);
    } else {
      if (this.y <= this.min && b.velocity.y < 0) this.turn(time, 0, this.speed);
      else if (this.y >= this.max && b.velocity.y > 0) this.turn(time, 0, -this.speed);
    }
    this.syncPartner();
  }

  private turn(time: number, vx: number, vy: number): void {
    // Short rest at each end so children can step on/off calmly.
    this.pauseUntil = time + 700;
    this.resume = { vx, vy };
    this.body.setVelocity(0, 0);
  }

  syncPartner(): void {
    this.partner.setPosition(this.x + TILE, this.y);
  }

  override destroy(fromScene?: boolean): void {
    this.partner.destroy();
    super.destroy(fromScene);
  }
}
