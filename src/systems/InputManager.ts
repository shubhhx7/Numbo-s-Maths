import Phaser from 'phaser';
import { services } from './Services';

/**
 * Merges keyboard and touch input for the GameScene.
 * Keyboard: A/Left, D/Right, W/Up/Space jump, Esc/P pause, F fullscreen, hold R to restart checkpoint.
 */
export class InputManager {
  private keys: Record<string, Phaser.Input.Keyboard.Key> = {};
  private scene: Phaser.Scene;
  private jumpQueued = false;
  private pauseQueued = false;
  private fullscreenQueued = false;
  restartHeldMs = 0;
  /** Test hook / autopilot can drive the player. */
  virtual = { left: false, right: false, jump: false };
  private virtualJumpQueued = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const kb = scene.input.keyboard;
    if (kb) {
      const K = Phaser.Input.Keyboard.KeyCodes;
      const add = (name: string, code: number) => { this.keys[name] = kb.addKey(code, true, false); };
      add('left', K.LEFT); add('a', K.A); add('right', K.RIGHT); add('d', K.D);
      add('up', K.UP); add('w', K.W); add('space', K.SPACE);
      add('esc', K.ESC); add('p', K.P); add('f', K.F); add('r', K.R);
      const jumpKeys = ['up', 'w', 'space'];
      for (const k of jumpKeys) this.keys[k].on('down', () => { this.jumpQueued = true; this.onKeyboardUsed(); });
      this.keys.esc.on('down', () => { this.pauseQueued = true; });
      this.keys.p.on('down', () => { this.pauseQueued = true; });
      this.keys.f.on('down', () => { this.fullscreenQueued = true; });
      for (const k of ['left', 'a', 'right', 'd']) this.keys[k].on('down', () => this.onKeyboardUsed());
    }
  }

  private onKeyboardUsed(): void {
    // On conventional desktops, hide touch controls again once the keyboard is used.
    if (!services.responsive.primaryCoarse && services.touch.visible && !services.touch.touchUsed) services.touch.setVisible(false);
  }

  get left(): boolean {
    return this.isDown('left', 'a') || services.touch.left || this.virtual.left;
  }

  get right(): boolean {
    return this.isDown('right', 'd') || services.touch.right || this.virtual.right;
  }

  get jumpHeld(): boolean {
    return this.isDown('up', 'w', 'space') || services.touch.jumpHeld || this.virtual.jump;
  }

  consumeJump(): boolean {
    const touch = services.touch.consumeJump();
    const q = this.jumpQueued || touch || this.virtualJumpQueued;
    this.jumpQueued = false;
    this.virtualJumpQueued = false;
    return q;
  }

  pressVirtualJump(): void {
    this.virtualJumpQueued = true;
  }

  consumePause(): boolean {
    const q = this.pauseQueued;
    this.pauseQueued = false;
    return q;
  }

  consumeFullscreen(): boolean {
    const q = this.fullscreenQueued;
    this.fullscreenQueued = false;
    return q;
  }

  /** Accumulates while R is held; restart triggers after a full second (accidental-press protection). */
  updateRestart(dtMs: number): boolean {
    if (this.keys.r?.isDown) {
      this.restartHeldMs += dtMs;
      if (this.restartHeldMs >= 1000) { this.restartHeldMs = -100000; return true; }
    } else if (this.restartHeldMs !== 0) {
      this.restartHeldMs = 0;
    }
    return false;
  }

  reset(): void {
    this.jumpQueued = false;
    this.pauseQueued = false;
    this.virtual = { left: false, right: false, jump: false };
    for (const k of Object.values(this.keys)) k.reset();
    services.touch.releaseAll();
  }

  private isDown(...names: string[]): boolean {
    return names.some((n) => this.keys[n]?.isDown);
  }

  destroy(): void {
    const kb = this.scene.input.keyboard;
    if (!kb) return;
    for (const k of Object.values(this.keys)) { k.removeAllListeners(); kb.removeKey(k); }
    this.keys = {};
  }
}
