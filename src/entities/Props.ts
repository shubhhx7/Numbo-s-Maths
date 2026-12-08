import Phaser from 'phaser';
import { DEPTH, TILE } from '../config/GameConfig';
import { PALETTE } from '../ui/theme';
import { AssetManager } from '../systems/AssetManager';
import { darkTxt, drawPanel } from '../ui/text';
import { reducedMotion } from '../systems/Services';

/** Bouncy spring - launches Numbo up to a bonus ledge. */
export class Spring extends Phaser.GameObjects.Sprite {
  readonly zone: Phaser.GameObjects.Zone;
  private cooldownUntil = 0;

  constructor(scene: Phaser.Scene, c: number, r: number) {
    const f = AssetManager.frame(scene, 'tiles', 'spring');
    super(scene, c * TILE + TILE / 2, (r + 1) * TILE, f.key, f.frame);
    this.setOrigin(0.5, 1).setDepth(DEPTH.blocks);
    scene.add.existing(this);
    this.zone = scene.add.zone(this.x, this.y - 22, 50, 40);
    scene.physics.add.existing(this.zone, true);
  }

  trigger(time: number): boolean {
    if (time < this.cooldownUntil) return false;
    this.cooldownUntil = time + 400;
    const out = AssetManager.frame(this.scene, 'tiles', 'spring_out');
    const rest = AssetManager.frame(this.scene, 'tiles', 'spring');
    this.setTexture(out.key, out.frame);
    this.scene.time.delayedCall(250, () => this.setTexture(rest.key, rest.frame));
    return true;
  }
}

/** Tutorial / story sign that shows a speech bubble when Numbo is near. */
export class Sign {
  private bubble: Phaser.GameObjects.Container;
  readonly x: number;
  private shown = false;
  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene, c: number, r: number, text: string) {
    this.scene = scene;
    this.x = c * TILE + TILE / 2;
    const y = (r + 1) * TILE;
    const f = AssetManager.frame(scene, 'tiles', 'sign');
    scene.add.image(this.x, y + 2, f.key, f.frame).setOrigin(0.5, 1).setDepth(DEPTH.decorBack);
    const label = darkTxt(scene, 0, 0, text, 26, { wrap: 380 });
    const w = Math.min(420, label.width + 40);
    const h = label.height + 30;
    const bg = scene.add.graphics();
    drawPanel(bg, 0, 0, w, h, { radius: 18, border: 3, borderColor: PALETTE.plateEdge, fill: PALETTE.plate });
    bg.fillStyle(0xffffff, 1).fillTriangle(-14, h / 2 - 2, 14, h / 2 - 2, 0, h / 2 + 18);
    bg.lineStyle(4, PALETTE.plateEdge, 1).lineBetween(-14, h / 2, 0, h / 2 + 18).lineBetween(14, h / 2, 0, h / 2 + 18);
    this.bubble = scene.add.container(this.x, y - TILE - h / 2 - 34, [bg, label]).setDepth(DEPTH.worldUi).setAlpha(0).setScale(0.8);
  }

  /** Only the sign closest to Numbo shows its bubble, so neighbouring bubbles never overlap. */
  update(playerX: number, nearest = true): void {
    const near = nearest && Math.abs(playerX - this.x) < 230;
    if (near === this.shown) return;
    this.shown = near;
    this.scene.tweens.killTweensOf(this.bubble);
    this.scene.tweens.add({ targets: this.bubble, alpha: near ? 1 : 0, scale: near ? 1 : 0.8, duration: 200, ease: 'Back.Out' });
  }
}

/** Treasure lock: open it with the key to release bonus gems. */
export class TreasureLock extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;
  readonly lockId: string;
  readonly gems: number;
  opened = false;

  constructor(scene: Phaser.Scene, id: string, c: number, r: number, gems: number) {
    const f = AssetManager.frame(scene, 'tiles', 'lock_yellow');
    super(scene, c * TILE + TILE / 2, r * TILE + TILE / 2, f.key, f.frame);
    this.lockId = id;
    this.gems = gems;
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.blocks);
  }

  open(): void {
    if (this.opened) return;
    this.opened = true;
    this.body.enable = false;
    this.scene.tweens.add({ targets: this, scale: 1.3, alpha: 0, angle: 20, duration: 350, onComplete: () => this.setVisible(false) });
  }
}

/** The friendly frog guardian of Pattern Castle. */
export class Guardian extends Phaser.GameObjects.Sprite {
  private bubble: Phaser.GameObjects.Container;
  private bubbleText: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, c: number, r: number) {
    const f = AssetManager.frame(scene, 'sunny', 'frog_idle_0');
    super(scene, c * TILE + TILE, (r + 1) * TILE + 15, f.key, f.frame);
    // SunnyLand frog (faces left, towards Numbo) at a whole-number pixel scale.
    this.setOrigin(0.5, 1).setScale(5).setDepth(DEPTH.enemies).setFlipX(false);
    scene.add.existing(this);
    if (scene.anims.exists('sl-frog-idle')) this.play('sl-frog-idle');
    const bg = scene.add.graphics();
    drawPanel(bg, 0, 0, 300, 96, { radius: 20, border: 3, borderColor: PALETTE.plateEdge, fill: PALETTE.plate });
    bg.fillStyle(0xffffff, 1).fillTriangle(40, 44, 80, 44, 70, 70);
    this.bubbleText = darkTxt(scene, 0, 0, 'Hello, Numbo!', 26, { wrap: 270 });
    this.bubble = scene.add.container(this.x - 40, this.y - 230, [bg, this.bubbleText]).setDepth(DEPTH.worldUi);
  }

  say(text: string): void {
    this.bubbleText.setText(text);
    this.scene.tweens.add({ targets: this.bubble, scale: { from: 0.85, to: 1 }, duration: 220, ease: 'Back.Out' });
  }

  happy(): void {
    const jump = AssetManager.frame(this.scene, 'sunny', 'frog_jump_0');
    this.anims.stop();
    this.setTexture(jump.key, jump.frame);
    this.scene.tweens.add({
      targets: this, y: this.y - (reducedMotion() ? 20 : 60), duration: 260, yoyo: true, ease: 'Quad.Out',
      onComplete: () => { if (this.scene.anims.exists('sl-frog-idle')) this.play('sl-frog-idle'); },
    });
  }

  stepAside(): void {
    this.bubble.setVisible(false);
    this.happy();
    this.scene.tweens.add({ targets: this, x: this.x + 150, duration: 900, delay: 300, ease: 'Sine.InOut' });
  }
}

/** A plank of the number bridge (2 tiles wide) with a number above it. */
export class BridgePlank {
  readonly images: Phaser.GameObjects.Image[] = [];
  readonly label: Phaser.GameObjects.Text;
  readonly bubble: Phaser.GameObjects.Container;
  readonly zone: Phaser.GameObjects.Zone;
  readonly x: number;
  readonly y: number;
  private scene: Phaser.Scene;
  missing: boolean;
  private bg: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, c: number, r: number, text: string, missing: boolean) {
    this.scene = scene;
    this.missing = missing;
    this.x = c * TILE + TILE;
    this.y = r * TILE;
    for (let i = 0; i < 2; i++) {
      const f = AssetManager.frame(scene, 'tiles', 'bridge');
      this.images.push(scene.add.image(c * TILE + TILE / 2 + i * TILE, r * TILE + TILE / 2, f.key, f.frame).setDepth(DEPTH.tiles + 1));
    }
    this.zone = scene.add.zone(this.x, this.y + 14, TILE * 2, 28);
    scene.physics.add.existing(this.zone, true);
    const body = this.zone.body as Phaser.Physics.Arcade.StaticBody;
    body.checkCollision.down = false;
    body.checkCollision.left = false;
    body.checkCollision.right = false;
    body.enable = false;
    this.bg = scene.add.graphics();
    this.drawBubble(missing);
    this.label = darkTxt(scene, 0, 0, text, 36);
    this.bubble = scene.add.container(this.x, this.y - 96, [this.bg, this.label]).setDepth(DEPTH.worldUi);
    // Before the bridge is fixed, the planks are wobbly magic outlines.
    for (const img of this.images) img.setAlpha(missing ? 0 : 0.45);
    if (!reducedMotion() && !missing) scene.tweens.add({ targets: this.images, y: '+=6', duration: 900 + Math.random() * 300, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  }

  private drawBubble(missing: boolean): void {
    this.bg.clear();
    drawPanel(this.bg, 0, 0, 92, 60, { radius: 16, border: 3, borderColor: PALETTE.plateEdge, fill: missing ? 0xffe58a : PALETTE.plate });
  }

  fill(text: string, delay: number): void {
    this.missing = false;
    this.label.setText(text);
    this.drawBubble(false);
    for (const img of this.images) { img.setAlpha(1); img.y -= 260; }
    this.scene.tweens.add({ targets: this.images, y: '+=260', delay, duration: 450, ease: 'Bounce.Out' });
  }

  solidify(delay: number): void {
    this.scene.tweens.killTweensOf(this.images);
    this.scene.time.delayedCall(delay, () => {
      this.images.forEach((img, i) => { img.setAlpha(1); img.y = this.y + TILE / 2; img.x = this.x - TILE / 2 + i * TILE; });
      this.scene.tweens.add({ targets: this.images, scaleY: 1.25, duration: 100, yoyo: true });
      (this.zone.body as Phaser.Physics.Arcade.StaticBody).enable = true;
    });
  }
}
