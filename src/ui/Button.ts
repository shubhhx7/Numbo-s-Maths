import Phaser from 'phaser';
import { COLORS } from '../config/GameConfig';
import { services } from '../systems/Services';
import { txt } from './text';

export type ButtonColor = 'yellow' | 'blue' | 'green' | 'red' | 'grey';

export interface ButtonOpts {
  width?: number;
  height?: number;
  color?: ButtonColor;
  icon?: string;
  fontSize?: number;
  round?: boolean;
  ariaLabel?: string;
  disabled?: boolean;
  /** Mirror the icon horizontally (e.g. a 'back' arrow). */
  flipIcon?: boolean;
}

/**
 * Large, friendly button (Kenney UI Pack nine-slice) with hover/press states,
 * keyboard focus ring and click sound. Minimum height 72 internal px (> 48 CSS px on phones).
 */
export class Button extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.NineSlice | Phaser.GameObjects.Image;
  private ring: Phaser.GameObjects.Graphics;
  label?: Phaser.GameObjects.Text;
  private iconImg?: Phaser.GameObjects.Image;
  readonly bw: number;
  readonly bh: number;
  private onClick: () => void;
  focused = false;
  disabled: boolean;
  readonly ariaLabel: string;

  constructor(scene: Phaser.Scene, x: number, y: number, text: string, onClick: () => void, opts: ButtonOpts = {}) {
    super(scene, x, y);
    const round = opts.round ?? false;
    this.bw = opts.width ?? (round ? 88 : 320);
    this.bh = opts.height ?? (round ? 88 : 84);
    this.onClick = onClick;
    this.disabled = opts.disabled ?? false;
    this.ariaLabel = opts.ariaLabel ?? text;
    const color = opts.color ?? 'yellow';
    const key = round ? `ui-round-${color}` : `ui-btn-${color}`;
    if (!round && scene.textures.exists(key)) {
      this.bg = scene.add.nineslice(0, 0, key, undefined, this.bw, this.bh, 20, 20, 20, 24);
    } else if (scene.textures.exists(key)) {
      this.bg = scene.add.image(0, 0, key).setDisplaySize(this.bw, this.bh);
    } else {
      const g = scene.add.graphics();
      g.fillStyle(COLORS.yellow).fillRoundedRect(-this.bw / 2, -this.bh / 2, this.bw, this.bh, 18);
      this.bg = scene.add.image(0, 0, '__WHITE').setDisplaySize(1, 1).setVisible(false);
      this.add(g);
    }
    this.add(this.bg);
    const darkText = color === 'yellow' || color === 'grey';
    if (opts.icon && scene.textures.exists(opts.icon)) {
      const size = Math.min(this.bh * 0.56, 56);
      this.iconImg = scene.add.image(text ? -this.bw / 2 + 16 + size / 2 : 0, -3, opts.icon).setDisplaySize(size, size);
      if (darkText) this.iconImg.setTint(COLORS.navy);
      if (opts.flipIcon) this.iconImg.setFlipX(true);
      this.add(this.iconImg);
    }
    if (text) {
      const offset = this.iconImg ? 22 : 0;
      this.label = txt(scene, offset, -4, text, opts.fontSize ?? 34, darkText ? { color: COLORS.navyCss, strokeThickness: 0 } : {});
      this.add(this.label);
    }
    this.ring = scene.add.graphics();
    this.ring.lineStyle(6, COLORS.yellow, 1);
    this.ring.strokeRoundedRect(-this.bw / 2 - 8, -this.bh / 2 - 8, this.bw + 16, this.bh + 16, round ? this.bh / 2 + 8 : 22);
    this.ring.lineStyle(3, COLORS.navy, 1);
    this.ring.strokeRoundedRect(-this.bw / 2 - 11, -this.bh / 2 - 11, this.bw + 22, this.bh + 22, round ? this.bh / 2 + 11 : 25);
    this.ring.setVisible(false);
    this.add(this.ring);

    this.setSize(this.bw, this.bh);
    // Phaser offsets the local pointer by the display origin (half the size) before testing the
    // hit area, so the rectangle starts at 0,0 and covers the whole button.
    this.setInteractive(new Phaser.Geom.Rectangle(0, 0, this.bw, this.bh), Phaser.Geom.Rectangle.Contains);
    if (this.input) this.input.cursor = 'pointer';
    this.on('pointerover', () => { if (!this.disabled) this.setScale(1.04); });
    this.on('pointerout', () => this.setScale(1));
    this.on('pointerdown', () => { if (!this.disabled) this.setScale(0.96); });
    this.on('pointerup', () => { this.setScale(1); this.activate(); });
    this.setDisabled(this.disabled);
    scene.add.existing(this);
  }

  setIcon(key: string): void {
    if (this.iconImg && this.scene.textures.exists(key)) this.iconImg.setTexture(key);
  }

  setText(text: string): void {
    this.label?.setText(text);
  }

  setDisabled(d: boolean): void {
    this.disabled = d;
    this.setAlpha(d ? 0.5 : 1);
  }

  setFocused(f: boolean): void {
    this.focused = f;
    this.ring.setVisible(f);
  }

  activate(): void {
    if (this.disabled || !this.visible) return;
    services.audio?.play('sfx-click');
    this.onClick();
  }
}

/** Keyboard navigation (arrows / Tab / Enter / Space) for a set of buttons. */
export class MenuNav {
  private scene: Phaser.Scene;
  private buttons: Button[] = [];
  private index = -1;
  private columns: number;
  private handler: (e: KeyboardEvent) => void;
  /** Set false while a dialog with its own MenuNav is open on top. */
  enabled = true;

  constructor(scene: Phaser.Scene, buttons: Button[] = [], columns = 1) {
    this.scene = scene;
    this.columns = columns;
    this.handler = (e: KeyboardEvent) => this.onKey(e);
    scene.input.keyboard?.on('keydown', this.handler);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
    this.setButtons(buttons);
  }

  setButtons(buttons: Button[]): void {
    this.buttons = buttons;
    for (const b of buttons) b.on('pointerover', () => this.focus(this.buttons.indexOf(b), false));
  }

  focus(i: number, announceIt = true): void {
    if (!this.buttons.length) return;
    this.index = (i + this.buttons.length) % this.buttons.length;
    this.buttons.forEach((b, j) => b.setFocused(j === this.index));
    if (announceIt) {
      const el = document.getElementById('sr-announcer');
      if (el) el.textContent = this.buttons[this.index].ariaLabel;
    }
  }

  private move(delta: number): void {
    if (!this.buttons.length) return;
    let i = this.index < 0 ? (delta > 0 ? -1 : 0) : this.index;
    for (let n = 0; n < this.buttons.length; n++) {
      i = (i + delta + this.buttons.length) % this.buttons.length;
      if (!this.buttons[i].disabled && this.buttons[i].visible) break;
    }
    this.focus(i);
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.enabled || !this.scene.scene.isActive()) return;
    switch (e.code) {
      case 'ArrowDown': this.move(this.columns > 1 ? this.columns : 1); break;
      case 'ArrowUp': this.move(this.columns > 1 ? -this.columns : -1); break;
      case 'ArrowRight': this.move(1); break;
      case 'ArrowLeft': this.move(-1); break;
      case 'Tab': e.preventDefault(); this.move(e.shiftKey ? -1 : 1); break;
      case 'Enter':
      case 'Space':
      case 'NumpadEnter':
        e.preventDefault();
        if (this.index >= 0) this.buttons[this.index]?.activate();
        else this.move(1);
        break;
    }
  }

  destroy(): void {
    this.scene.input.keyboard?.off('keydown', this.handler);
  }
}
