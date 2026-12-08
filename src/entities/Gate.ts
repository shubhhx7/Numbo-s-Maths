import Phaser from 'phaser';
import { DEPTH, TILE } from '../config/GameConfig';
import { AssetManager } from '../systems/AssetManager';
import { reducedMotion } from '../systems/Services';
import { txt } from '../ui/text';

/**
 * A full-height magic gate that blocks the path until its challenge is solved.
 * Tall enough that it can never be jumped over (no shortcuts, no softlocks).
 */
export class Gate {
  readonly zone: Phaser.GameObjects.Zone;
  private tiles: Phaser.GameObjects.Image[] = [];
  private lockIcon: Phaser.GameObjects.Image;
  private label: Phaser.GameObjects.Text;
  open = false;
  readonly x: number;
  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene, c: number, topR: number, bottomR: number, frame = 'block_strong_empty') {
    this.scene = scene;
    this.x = c * TILE + TILE / 2;
    const h = (bottomR - topR + 1) * TILE;
    this.zone = scene.add.zone(this.x, topR * TILE + h / 2, TILE - 8, h);
    scene.physics.add.existing(this.zone, true);
    for (let r = topR; r <= bottomR; r++) {
      const f = AssetManager.frame(scene, 'tiles', r === bottomR - 1 ? 'lock_yellow' : frame);
      this.tiles.push(scene.add.image(this.x, r * TILE + TILE / 2, f.key, f.frame).setDepth(DEPTH.blocks));
    }
    const lockTile = this.tiles[this.tiles.length - 2];
    this.lockIcon = lockTile;
    this.label = txt(scene, this.x, (bottomR - 2) * TILE + TILE / 2, '?', 40).setDepth(DEPTH.blocks + 1);
    if (!reducedMotion()) scene.tweens.add({ targets: this.label, scale: 1.15, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  }

  setLabel(text: string): void {
    this.label.setText(text);
  }

  unlock(onDone?: () => void): void {
    if (this.open) return;
    this.open = true;
    (this.zone.body as Phaser.Physics.Arcade.StaticBody).enable = false;
    this.label.destroy();
    const n = this.tiles.length;
    this.scene.tweens.add({ targets: this.lockIcon, angle: 360, scale: 1.4, duration: 300 });
    this.tiles.forEach((t, i) => {
      this.scene.tweens.add({
        targets: t, scale: 0, alpha: 0, angle: reducedMotion() ? 0 : 90, delay: 200 + (n - 1 - i) * 60, duration: 260, ease: 'Back.In',
        onComplete: () => t.destroy(),
      });
    });
    this.scene.time.delayedCall(200 + n * 60 + 260, () => onDone?.());
  }
}
