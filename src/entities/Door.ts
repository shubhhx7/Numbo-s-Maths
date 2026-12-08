import Phaser from 'phaser';
import { DEPTH, TILE } from '../config/GameConfig';
import { PALETTE } from '../ui/theme';
import type { Answer } from '../types/math';
import { AssetManager } from '../systems/AssetManager';
import { darkTxt, drawPanel } from '../ui/text';

/** A path door (two tiles tall) with an answer label. Walk into it to choose that path. */
export class Door {
  readonly zone: Phaser.GameObjects.Zone;
  readonly slot: number;
  readonly x: number;
  readonly bottomY: number;
  value: Answer = '';
  private bottom: Phaser.GameObjects.Image;
  private top: Phaser.GameObjects.Image;
  private sign: Phaser.GameObjects.Container;
  private label: Phaser.GameObjects.Text;
  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene, slot: number, c: number, r: number) {
    this.scene = scene;
    this.slot = slot;
    this.x = c * TILE + TILE / 2;
    this.bottomY = (r + 1) * TILE;
    const b = AssetManager.frame(scene, 'tiles', 'door_closed');
    const t = AssetManager.frame(scene, 'tiles', 'door_closed_top');
    this.bottom = scene.add.image(this.x, this.bottomY - TILE / 2, b.key, b.frame).setDepth(DEPTH.decorFront);
    this.top = scene.add.image(this.x, this.bottomY - TILE * 1.5, t.key, t.frame).setDepth(DEPTH.decorFront);
    this.zone = scene.add.zone(this.x, this.bottomY - 50, 24, 90);
    scene.physics.add.existing(this.zone, true);
    const bg = scene.add.graphics();
    drawPanel(bg, 0, 0, 104, 56, { radius: 14, border: 3, borderColor: PALETTE.plateEdge, fill: 0xfff3b0 });
    this.label = darkTxt(scene, 0, 0, '', 34);
    // Sign to the left of the door, at head height, so it is visible for both paths.
    this.sign = scene.add.container(this.x - 96, this.bottomY - TILE * 1.6, [bg, this.label]).setDepth(DEPTH.worldUi);
  }

  setValue(v: Answer): void {
    this.value = v;
    const s = String(v);
    this.label.setText(s).setFontSize(s === '<' || s === '>' ? 46 : 34);
  }

  openDoor(): void {
    const b = AssetManager.frame(this.scene, 'tiles', 'door_open');
    const t = AssetManager.frame(this.scene, 'tiles', 'door_open_top');
    this.bottom.setTexture(b.key, b.frame);
    this.top.setTexture(t.key, t.frame);
  }

  rattle(): void {
    this.scene.tweens.add({ targets: [this.bottom, this.top], x: this.x + 5, duration: 50, yoyo: true, repeat: 3, onComplete: () => { this.bottom.x = this.x; this.top.x = this.x; } });
    this.scene.tweens.add({ targets: this.sign, angle: { from: -6, to: 6 }, duration: 70, yoyo: true, repeat: 2, onComplete: () => this.sign.setAngle(0) });
  }
}
