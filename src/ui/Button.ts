import Phaser from 'phaser';
import { COLORS } from '../config/GameConfig';
import { reducedMotion, services } from '../systems/Services';
import { markUi, minTouch } from './layout';
import { BTN, SPACE } from './theme';
import { txt } from './text';
import { hasKids, INK, KG, PAINTED_ROUND, plank } from './kids';

export type ButtonColor = 'yellow' | 'blue' | 'green' | 'red' | 'grey' | 'purple';

export interface ButtonOpts {
  /** Fixed width. When omitted, text buttons size themselves to their label. */
  width?: number;
  minWidth?: number;
  height?: number;
  color?: ButtonColor;
  icon?: string;
  fontSize?: number;
  round?: boolean;
  ariaLabel?: string;
  disabled?: boolean;
  /** Mirror the icon horizontally (e.g. a 'back' arrow). */
  flipIcon?: boolean;
  /** Kids GUI frame used as the whole button face (round buttons only), fitted inside the button. */
  frame?: string;
  /** Important call to action: gentle idle bounce. Defaults to true for green buttons. */
  primary?: boolean;
}

/** Round bases from the Kids GUI pack for each colour role. */
const ROUND_BASE: Record<ButtonColor, string> = { yellow: 'base_orange', green: 'base_teal', blue: 'base_teal', red: 'base_red', grey: 'base_red', purple: 'base_purple' };
/** Plank tint per role: warm wood for actions, a softer wash for minor / destructive ones. */
const PLANK_TINT: Record<ButtonColor, number> = { yellow: 0xffffff, green: 0xffffff, blue: 0xffffff, purple: 0xffffff, red: 0xffd2c6, grey: 0xe9e1d0 };
const LABEL: Record<ButtonColor, string> = { yellow: INK.red, green: '#1f7a3a', blue: '#1d5fb8', purple: '#7a3bb8', red: INK.red, grey: '#6b5a44' };

/**
 * Kids GUI button. Text buttons are a leafy wooden plank (three-slice) with painted-style lettering;
 * round buttons use the pack's painted icon buttons (or a coloured base with a gold icon).
 * Hover / press scale feedback, one keyboard focus ring, click sound, disabled state and an idle
 * bounce for primary actions. Never smaller than the minimum touch size.
 */
export class Button extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform;
  private ring: Phaser.GameObjects.Graphics;
  label?: Phaser.GameObjects.Text;
  private iconImg?: Phaser.GameObjects.Image;
  private iconShadow?: Phaser.GameObjects.Image;
  readonly bw: number;
  readonly bh: number;
  private onClick: () => void;
  focused = false;
  disabled: boolean;
  readonly ariaLabel: string;
  private round: boolean;
  private painted = false;
  private custom = false;
  /** Holds the visuals; scaled for hover / press feedback so idle tweens on the button itself stay intact. */
  private inner: Phaser.GameObjects.Container;
  private idle?: Phaser.Tweens.Tween;
  private baseTint = 0xffffff;

  constructor(scene: Phaser.Scene, x: number, y: number, text: string, onClick: () => void, opts: ButtonOpts = {}) {
    super(scene, x, y);
    this.inner = scene.add.container(0, 0);
    this.add(this.inner);
    const round = (this.round = opts.round ?? false);
    const color = opts.color ?? 'yellow';
    const asked = opts.height ?? (round ? BTN.icon : BTN.lg.h);
    this.bh = Math.max(asked, minTouch(scene));
    const grow = this.bh / asked;
    const fontSize = Math.round((opts.fontSize ?? asked * 0.42) * Math.min(grow, 1.2));
    const hasIcon = !!opts.icon && scene.textures.exists(opts.icon);
    const iconSize = Math.min(this.bh * 0.46, 50);
    if (text) {
      this.label = round
        ? txt(scene, 0, -2, text, fontSize, { color: '#ffe27a', stroke: INK.rim, strokeThickness: Math.max(4, Math.round(fontSize * 0.12)) })
        : txt(scene, 0, -2, text, fontSize, { color: LABEL[color], stroke: INK.cream, strokeThickness: Math.max(2, Math.round(fontSize * 0.06)) });
    }
    const textW = this.label?.width ?? 0;
    const auto = Math.ceil(textW + (hasIcon && text ? iconSize + SPACE.sm : 0) + SPACE.xl * 2);
    this.bw = round ? Math.max(opts.width ?? this.bh, this.bh) : (opts.width ?? Math.max(opts.minWidth ?? 0, auto, this.bh * 1.8));
    this.onClick = onClick;
    this.disabled = opts.disabled ?? false;
    this.ariaLabel = opts.ariaLabel ?? text;

    if (round) {
      const paintedFrame = !text && opts.icon ? PAINTED_ROUND[opts.icon] : undefined;
      if (opts.frame && hasKids(scene, opts.frame)) {
        const img = scene.add.image(0, 0, KG, opts.frame);
        img.setScale(Math.min(this.bw / img.width, this.bh / img.height));
        this.bg = img;
        this.custom = true;
      } else if (paintedFrame && hasKids(scene, paintedFrame)) {
        this.painted = true;
        this.bg = scene.add.image(0, 0, KG, paintedFrame).setDisplaySize(this.bw, this.bh);
      } else if (hasKids(scene, ROUND_BASE[color])) {
        this.bg = scene.add.image(0, 0, KG, ROUND_BASE[color]).setDisplaySize(this.bw, this.bh);
      } else {
        const g = scene.add.graphics();
        g.fillStyle(COLORS.orange).fillCircle(0, 0, this.bh / 2);
        this.bg = g;
      }
    } else {
      const bodyH = this.bh * 0.84;
      const p = plank(scene, 0, 0, this.bw, bodyH);
      this.baseTint = PLANK_TINT[color];
      if (p instanceof Phaser.GameObjects.NineSlice) p.setTint(this.baseTint);
      this.bg = p;
    }
    this.inner.add(this.bg);
    if (hasIcon && !this.painted && !this.custom) {
      const size = round ? this.bh * 0.5 : iconSize;
      const group = text ? size + SPACE.sm + textW : size;
      const ix = text ? -group / 2 + size / 2 : 0;
      if (round) {
        this.iconShadow = scene.add.image(ix, 3, opts.icon!).setDisplaySize(size, size).setTint(0x6e0e16).setAlpha(0.7);
        if (opts.flipIcon) this.iconShadow.setFlipX(true);
        this.inner.add(this.iconShadow);
      }
      this.iconImg = scene.add.image(ix, round ? -1 : -2, opts.icon!).setDisplaySize(size, size);
      this.iconImg.setTint(round ? INK.gold : Phaser.Display.Color.HexStringToColor(LABEL[color]).color);
      if (opts.flipIcon) this.iconImg.setFlipX(true);
      this.inner.add(this.iconImg);
    }
    if (this.label) {
      this.inner.add(this.label);
      this.fitLabel();
    }
    this.ring = scene.add.graphics();
    this.ring.lineStyle(5, COLORS.orange, 1);
    this.ring.strokeRoundedRect(-this.bw / 2 - 7, -this.bh / 2 - 7, this.bw + 14, this.bh + 14, round ? this.bh / 2 + 7 : this.bh / 2);
    this.ring.setVisible(false);
    this.add(this.ring);

    this.setSize(this.bw, this.bh);
    // Phaser offsets the local pointer by the display origin (half the size) before testing the
    // hit area, so the rectangle starts at 0,0 and covers the whole button.
    this.setInteractive(new Phaser.Geom.Rectangle(0, 0, this.bw, this.bh), Phaser.Geom.Rectangle.Contains);
    if (this.input) this.input.cursor = 'pointer';
    this.on('pointerover', () => { if (!this.disabled) this.pressTo(1.06); });
    this.on('pointerout', () => this.pressTo(1));
    this.on('pointerdown', () => { if (!this.disabled) this.pressTo(0.92); });
    this.on('pointerup', () => { this.pressTo(1); this.activate(); });
    this.setDisabled(this.disabled);
    if ((opts.primary ?? color === 'green') && !reducedMotion()) {
      this.idle = scene.tweens.add({ targets: this.bg, scaleY: this.bg.scaleY * 1.04, scaleX: this.bg.scaleX * 1.02, y: -2, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    }
    markUi(this, `button:${this.ariaLabel || 'icon'}`, () => {
      const m = this.getWorldTransformMatrix();
      return { x: m.tx - (this.bw / 2) * m.a, y: m.ty - (this.bh / 2) * m.d, w: this.bw * m.a, h: this.bh * m.d };
    });
    scene.add.existing(this);
  }

  /** Smooth press / hover feedback. */
  private pressTo(scale: number): void {
    this.scene.tweens.killTweensOf(this.inner);
    if (reducedMotion()) { this.inner.setScale(scale); return; }
    this.scene.tweens.add({ targets: this.inner, scale, duration: 90, ease: 'Quad.Out' });
  }

  /** Extra artwork that moves with the hover / press feedback (e.g. a number on a door). */
  decorate(...objs: Phaser.GameObjects.GameObject[]): this {
    this.inner.add(objs);
    if (this.label) this.inner.bringToTop(this.label);
    return this;
  }

  setIcon(key: string): void {
    if (this.painted) {
      const frame = PAINTED_ROUND[key];
      if (frame && hasKids(this.scene, frame)) (this.bg as Phaser.GameObjects.Image).setFrame(frame).setDisplaySize(this.bw, this.bh);
      return;
    }
    if (this.iconImg && this.scene.textures.exists(key)) {
      const w = this.iconImg.displayWidth;
      this.iconImg.setTexture(key).setDisplaySize(w, w);
      this.iconShadow?.setTexture(key).setDisplaySize(w, w);
    }
  }

  setText(text: string): void {
    if (!this.label) return;
    this.label.setText(text).setScale(1);
    this.fitLabel();
  }

  /** Centre icon + label as a group and shrink the label if it would not fit. */
  private fitLabel(): void {
    if (!this.label) return;
    const iconSize = this.iconImg ? this.iconImg.displayWidth : 0;
    const iconSpace = this.iconImg ? iconSize + SPACE.sm : 0;
    const maxW = this.bw - (this.round ? SPACE.sm : SPACE.lg + SPACE.sm) * 2 - iconSpace;
    if (this.label.width > maxW) this.label.setScale(maxW / this.label.width);
    const textW = this.label.displayWidth;
    const group = iconSpace + textW;
    if (this.iconImg) this.iconImg.setX(-group / 2 + iconSize / 2);
    if (this.iconShadow && this.iconImg) this.iconShadow.setX(this.iconImg.x);
    this.label.setX(-group / 2 + iconSpace + textW / 2);
  }

  setDisabled(d: boolean): void {
    this.disabled = d;
    this.setAlpha(d ? 0.55 : 1);
    const bg = this.bg as unknown as { setTint?: (c: number) => void; clearTint?: () => void };
    bg.setTint?.(d ? 0xb8b0a4 : this.baseTint);
    if (d) this.idle?.pause(); else this.idle?.resume();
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
