import Phaser from 'phaser';
import { DEPTH } from '../config/GameConfig';
import type { Answer } from '../types/math';
import { AssetManager } from '../systems/AssetManager';
import { darkTxt } from '../ui/text';
import { reducedMotion } from '../systems/Services';

/** A "question/answer block": jump into it from below to choose its number. */
export class AnswerBlock extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;
  value: Answer = '';
  readonly label: Phaser.GameObjects.Text;
  readonly slot: number;
  blockState: 'idle' | 'correct' | 'locked' | 'used' = 'idle';
  private badge?: Phaser.GameObjects.Text;
  private baseFrame: string;
  /** Occasional sparkle on the corner while the block waits for an answer (visual only). */
  private twinkle?: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, x: number, y: number, slot: number, baseFrame = 'block_yellow') {
    const f = AssetManager.frame(scene, 'tiles', baseFrame);
    super(scene, x, y, f.key, f.frame);
    this.baseFrame = baseFrame;
    this.slot = slot;
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.blocks);
    this.label = darkTxt(scene, x, y, '', 34).setDepth(DEPTH.blocks + 1);
    if (!reducedMotion() && scene.textures.exists('scn-twinkle')) {
      this.twinkle = scene.add.image(x + 24, y - 24, 'scn-twinkle').setDepth(DEPTH.blocks + 2).setScale(0);
      scene.tweens.add({ targets: this.twinkle, scale: { from: 0, to: 0.6 }, angle: { from: 0, to: 90 }, duration: 380, yoyo: true, repeat: -1, repeatDelay: 1700 + slot * 410, delay: 300 + slot * 520, ease: 'Sine.InOut' });
    }
  }

  setValue(v: Answer): void {
    this.value = v;
    const s = String(v);
    this.label.setText(s);
    this.label.setFontSize(s.length >= 3 ? 28 : s === '<' || s === '>' ? 44 : 36);
    this.setState('idle');
    this.badge?.destroy();
    this.badge = undefined;
  }

  override setState(state: 'idle' | 'correct' | 'locked' | 'used'): this {
    this.blockState = state;
    const frames = { idle: this.baseFrame, correct: 'block_green', locked: 'block_empty', used: 'block_blue' } as const;
    const f = AssetManager.frame(this.scene, 'tiles', frames[state]);
    this.setTexture(f.key, f.frame);
    // Cream numbers with a dark outline read clearly on the brown SunnyLand blocks.
    this.label.setColor(state === 'correct' ? '#b8ff9a' : '#fff6dc');
    this.label.setStroke('#3b1d12', 7);
    if (state === 'correct') this.setTint(0xc8ffc0); else this.clearTint();
    this.label.setAlpha(state === 'locked' ? 0.5 : 1);
    this.twinkle?.setVisible(state === 'idle');
    return this;
  }

  /** Visual bump only - the static body stays put. */
  bump(): void {
    const targets = [this, this.label, this.badge].filter(Boolean);
    this.scene.tweens.add({ targets, y: '-=14', duration: 80, yoyo: true, ease: 'Quad.Out' });
  }

  wobble(): void {
    if (reducedMotion()) { this.bump(); return; }
    this.scene.tweens.add({ targets: [this, this.label], angle: { from: -8, to: 8 }, duration: 60, yoyo: true, repeat: 2, onComplete: () => { this.setAngle(0); this.label.setAngle(0); } });
  }

  /** Small order badge (1, 2, 3...) for ordering challenges. */
  setBadge(text: string): void {
    this.badge?.destroy();
    this.badge = darkTxt(this.scene, this.x + 26, this.y - 28, text, 22).setDepth(DEPTH.blocks + 2);
    this.badge.setBackgroundColor('#ffd84d').setPadding(6, 2, 6, 2);
  }

  override destroy(fromScene?: boolean): void {
    this.label.destroy();
    this.badge?.destroy();
    this.twinkle?.destroy();
    super.destroy(fromScene);
  }
}
