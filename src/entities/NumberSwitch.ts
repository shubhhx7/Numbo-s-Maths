import Phaser from 'phaser';
import { COLORS, DEPTH, TILE } from '../config/GameConfig';
import { PALETTE } from '../ui/theme';
import type { Answer } from '../types/math';
import { AssetManager } from '../systems/AssetManager';
import { darkTxt, drawPanel } from '../ui/text';

const COLORS_CYCLE = ['blue', 'green', 'yellow', 'red'] as const;

/** Floor switch with a number sign. Jump ONTO it to choose (walking over does nothing). */
export class NumberSwitch extends Phaser.GameObjects.Sprite {
  readonly zone: Phaser.GameObjects.Zone;
  readonly slot: number;
  value: Answer = '';
  pressed = false;
  private color: string;
  private sign: Phaser.GameObjects.Container;
  private label: Phaser.GameObjects.Text;
  private post: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, slot: number, c: number, r: number) {
    const color = COLORS_CYCLE[slot % COLORS_CYCLE.length];
    const f = AssetManager.frame(scene, 'tiles', `switch_${color}`);
    super(scene, c * TILE + TILE / 2, (r + 1) * TILE, f.key, f.frame);
    this.color = color;
    this.slot = slot;
    this.setOrigin(0.5, 1).setDepth(DEPTH.blocks);
    scene.add.existing(this);
    this.zone = scene.add.zone(this.x, this.y - 18, 52, 36);
    scene.physics.add.existing(this.zone, true);
    const signY = this.y - 150;
    this.post = scene.add.graphics().setDepth(DEPTH.blocks - 1);
    this.post.fillStyle(COLORS.navy, 1).fillRect(this.x - 4, signY, 8, 100);
    const bg = scene.add.graphics();
    drawPanel(bg, 0, 0, 96, 64, { radius: 16, border: 3, borderColor: PALETTE.plateEdge, fill: PALETTE.plate });
    this.label = darkTxt(scene, 0, 0, '', 36);
    this.sign = scene.add.container(this.x, signY, [bg, this.label]).setDepth(DEPTH.blocks + 1);
  }

  setValue(v: Answer): void {
    this.value = v;
    this.label.setText(String(v));
    this.release();
  }

  press(): void {
    this.pressed = true;
    const f = AssetManager.frame(this.scene, 'tiles', `switch_${this.color}_pressed`);
    this.setTexture(f.key, f.frame);
    this.scene.tweens.add({ targets: this.sign, y: this.sign.y + 6, duration: 80, yoyo: true });
  }

  release(): void {
    this.pressed = false;
    const f = AssetManager.frame(this.scene, 'tiles', `switch_${this.color}`);
    this.setTexture(f.key, f.frame);
  }

  celebrate(): void {
    this.label.setColor('#2e9e57');
    this.scene.tweens.add({ targets: this.sign, scale: 1.2, duration: 160, yoyo: true, repeat: 1 });
  }

  wobble(): void {
    this.scene.tweens.add({ targets: this.sign, angle: { from: -8, to: 8 }, duration: 70, yoyo: true, repeat: 2, onComplete: () => this.sign.setAngle(0) });
  }
}
