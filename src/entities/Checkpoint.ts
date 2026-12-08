import Phaser from 'phaser';
import { DEPTH, TILE } from '../config/GameConfig';
import { AssetManager } from '../systems/AssetManager';

/** Flag that becomes the respawn point once touched. */
export class Checkpoint extends Phaser.GameObjects.Sprite {
  readonly zone: Phaser.GameObjects.Zone;
  readonly id: string;
  active2 = false;
  readonly respawnX: number;
  readonly respawnY: number;

  constructor(scene: Phaser.Scene, id: string, c: number, r: number) {
    const f = AssetManager.frame(scene, 'tiles', 'flag_off');
    super(scene, c * TILE + TILE / 2, (r + 1) * TILE, f.key, f.frame);
    this.id = id;
    this.setOrigin(0.5, 1).setDepth(DEPTH.items).setScale(1.2);
    scene.add.existing(this);
    this.zone = scene.add.zone(this.x, this.y - 64, 70, 128);
    scene.physics.add.existing(this.zone, true);
    this.respawnX = this.x;
    this.respawnY = this.y;
  }

  activate(): boolean {
    if (this.active2) return false;
    this.active2 = true;
    if (this.scene.anims.exists('flag-wave')) this.play('flag-wave');
    this.scene.tweens.add({ targets: this, scaleY: 1.35, duration: 120, yoyo: true });
    return true;
  }
}
