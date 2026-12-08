import Phaser from 'phaser';
import { DEPTH, PHYSICS, PLAYER } from '../config/GameConfig';
import type { InputManager } from '../systems/InputManager';
import { services, reducedMotion } from '../systems/Services';
import { AssetManager } from '../systems/AssetManager';

/**
 * Numbo - the player character.
 * Acceleration/deceleration, coyote time, jump buffering, variable jump height,
 * gentle knockback and invulnerability blinking.
 */
export class Player extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;
  private coyote = 0;
  private buffer = 0;
  private jumping = false;
  private airTime = 0;
  private wasGrounded = true;
  invulnerableUntil = 0;
  frozen = false;
  facing: 1 | -1 = 1;
  /** Time (ms) spent airborne before the last landing - used by switches. */
  lastAirTime = 0;
  justLanded = false;
  private dust?: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    const f = AssetManager.frame(scene, 'characters', 'character_green_idle');
    super(scene, x, y, f.key, f.frame);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setScale(PLAYER.scale);
    this.setOrigin(0.5, 1);
    this.setDepth(DEPTH.player);
    this.body.setSize(PLAYER.bodyWidth, PLAYER.bodyHeight);
    this.body.setOffset(PLAYER.bodyOffsetX, PLAYER.bodyOffsetY);
    this.body.setMaxVelocity(PHYSICS.runSpeed * 1.6, PHYSICS.maxFallSpeed);
    this.body.setGravityY(0);
    if (scene.anims.exists('numbo-idle')) this.play('numbo-idle');
    if (!reducedMotion()) {
      this.dust = scene.add.particles(0, 0, 'dot', {
        speed: { min: 30, max: 90 }, angle: { min: 200, max: 340 }, lifespan: 350, scale: { start: 0.6, end: 0 },
        alpha: { start: 0.7, end: 0 }, tint: 0xffffff, emitting: false, gravityY: -40,
      }).setDepth(DEPTH.player - 1);
    }
  }

  get grounded(): boolean {
    return this.body.blocked.down || this.body.touching.down;
  }

  override update(input: InputManager, dtMs: number): void {
    const dt = dtMs / 1000;
    const body = this.body;
    const grounded = this.grounded;
    this.justLanded = false;

    if (grounded) {
      this.coyote = PHYSICS.coyoteMs;
      if (!this.wasGrounded) this.onLand();
      this.airTime = 0;
      this.jumping = false;
    } else {
      this.coyote -= dtMs;
      this.airTime += dtMs;
    }
    this.wasGrounded = grounded;

    if (input.consumeJump()) this.buffer = PHYSICS.jumpBufferMs;
    else this.buffer -= dtMs;

    if (this.frozen) {
      body.setAccelerationX(0);
      body.setVelocityX(body.velocity.x * 0.85);
      this.updateAnim(grounded);
      return;
    }

    // Horizontal movement.
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const knockedBack = this.scene.time.now < this.invulnerableUntil - PHYSICS.invulnerableMs + 350;
    if (!knockedBack) {
      const target = dir * PHYSICS.runSpeed;
      const accel = dir !== 0 ? (grounded ? PHYSICS.groundAccel : PHYSICS.airAccel) : grounded ? PHYSICS.groundDecel : PHYSICS.airDecel;
      // Turn around faster for responsiveness.
      const turning = dir !== 0 && Math.sign(body.velocity.x) === -dir;
      const a = accel * (turning ? 1.8 : 1) * dt;
      const vx = body.velocity.x;
      body.setVelocityX(vx < target ? Math.min(vx + a, target) : Math.max(vx - a, target));
      if (dir !== 0) this.facing = dir as 1 | -1;
    }
    this.setFlipX(this.facing < 0);

    // Jump (buffered + coyote time).
    if (this.buffer > 0 && this.coyote > 0) {
      this.buffer = 0;
      this.coyote = 0;
      this.jumping = true;
      body.setVelocityY(-PHYSICS.jumpVelocity);
      services.audio.play('sfx-jump');
      this.squash(0.85, 1.15);
    }
    // Variable height: release early for a smaller hop.
    if (this.jumping && !input.jumpHeld && body.velocity.y < 0) {
      body.setVelocityY(body.velocity.y * PHYSICS.jumpCutMultiplier);
      this.jumping = false;
    }
    if (body.velocity.y >= 0) this.jumping = false;

    // Invulnerability blink.
    // Invulnerable: a gentle 2 Hz fade (never an on/off flash); a steady tint with calm motion.
    if (this.scene.time.now < this.invulnerableUntil) {
      this.setAlpha(reducedMotion() ? 0.6 : 0.6 + 0.3 * Math.cos((this.scene.time.now / 1000) * Math.PI * 4));
    } else this.setAlpha(1);

    this.updateAnim(grounded);
  }

  private onLand(): void {
    this.lastAirTime = this.airTime;
    this.justLanded = true;
    if (this.airTime > 280) {
      services.audio.play('sfx-land');
      this.squash(1.15, 0.88);
      this.dust?.explode(6, this.x, this.y);
    }
  }

  private updateAnim(grounded: boolean): void {
    const anims = this.scene.anims;
    let key: string;
    if (!grounded) key = this.body.velocity.y < 0 ? 'numbo-jump' : 'numbo-fall';
    else if (Math.abs(this.body.velocity.x) > 30) key = 'numbo-walk';
    else key = 'numbo-idle';
    if (this.scene.time.now < this.invulnerableUntil - PHYSICS.invulnerableMs + 400) key = 'numbo-hit';
    if (anims.exists(key) && this.anims.currentAnim?.key !== key) this.play(key);
    if (!grounded && !reducedMotion()) this.setAngle(Phaser.Math.Clamp(this.body.velocity.x / 60, -6, 6));
    else this.setAngle(0);
  }

  squash(sx: number, sy: number): void {
    if (reducedMotion()) return;
    this.scene.tweens.add({
      targets: this, scaleX: PLAYER.scale * sx, scaleY: PLAYER.scale * sy, duration: 70, yoyo: true, ease: 'Quad.Out',
      onComplete: () => this.setScale(PLAYER.scale),
    });
  }

  bounce(velocity = PHYSICS.stompBounce): void {
    this.body.setVelocityY(-velocity);
    this.jumping = false;
    this.coyote = 0;
  }

  isInvulnerable(): boolean {
    return this.scene.time.now < this.invulnerableUntil;
  }

  knockback(fromX: number): void {
    const dir = this.x < fromX ? -1 : 1;
    this.body.setVelocity(dir * PHYSICS.knockbackX, -PHYSICS.knockbackY);
    this.invulnerableUntil = this.scene.time.now + PHYSICS.invulnerableMs;
    this.jumping = false;
  }

  respawnAt(x: number, y: number): void {
    this.setPosition(x, y);
    this.body.reset(x, y);
    this.body.setVelocity(0, 0);
    this.setAlpha(1);
    this.invulnerableUntil = this.scene.time.now + PHYSICS.respawnInvulnerableMs;
    this.wasGrounded = false;
    this.jumping = false;
  }

  override destroy(fromScene?: boolean): void {
    this.dust?.destroy();
    super.destroy(fromScene);
  }
}
