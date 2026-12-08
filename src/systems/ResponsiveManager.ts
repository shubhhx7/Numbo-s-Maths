import Phaser from 'phaser';
import { computeGameSize } from './viewport';

export type ScreenMode = 'menu' | 'game';

interface FullscreenDoc extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  webkitFullscreenEnabled?: boolean;
}
interface FullscreenEl extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}
interface LockableOrientation extends ScreenOrientation {
  lock?: (o: string) => Promise<void>;
}

/**
 * Handles viewport size, orientation, fullscreen, touch detection and the rotate overlay.
 * Fullscreen / orientation lock are attempted only from user gestures and every
 * rejection is caught - many browsers (notably iPhone Safari) do not support them.
 */
export class ResponsiveManager {
  readonly game: Phaser.Game;
  readonly isTouch: boolean;
  readonly primaryCoarse: boolean;
  readonly isIOS: boolean;
  mode: ScreenMode = 'menu';
  /** True while the rotate overlay blocks the game. */
  blocked = false;
  private overlay: HTMLElement;
  private overlayFsBtn: HTMLElement;
  private fsBtn: HTMLButtonElement;
  private pauseBtn: HTMLButtonElement;
  private corner: HTMLElement;
  private listeners = new Set<(blocked: boolean) => void>();
  private refreshTimer: number | null = null;

  constructor(game: Phaser.Game) {
    this.game = game;
    const mq = (q: string) => typeof window.matchMedia === 'function' && window.matchMedia(q).matches;
    this.primaryCoarse = mq('(pointer: coarse)');
    this.isTouch = this.primaryCoarse || mq('(any-pointer: coarse)') || (navigator.maxTouchPoints ?? 0) > 0;
    this.isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1);
    this.overlay = document.getElementById('rotate-overlay')!;
    this.overlayFsBtn = document.getElementById('rotate-fullscreen')!;
    this.fsBtn = document.getElementById('btn-fullscreen') as HTMLButtonElement;
    this.pauseBtn = document.getElementById('btn-pause') as HTMLButtonElement;
    this.corner = document.getElementById('corner-buttons')!;

    const schedule = () => this.scheduleRefresh();
    window.addEventListener('resize', schedule);
    window.addEventListener('orientationchange', schedule);
    window.visualViewport?.addEventListener('resize', schedule);
    document.addEventListener('fullscreenchange', () => { this.updateFsIcon(); schedule(); });
    document.addEventListener('webkitfullscreenchange', () => { this.updateFsIcon(); schedule(); });
    screen.orientation?.addEventListener?.('change', schedule);

    this.fsBtn.addEventListener('click', () => { void this.toggleFullscreen(); });
    this.overlayFsBtn.addEventListener('click', () => { void this.enterFullscreenLandscape(); });
    this.fsBtn.hidden = !this.fullscreenSupported;
    this.overlayFsBtn.hidden = !this.fullscreenSupported;
    this.corner.hidden = false;
    this.refresh();
  }

  get fullscreenSupported(): boolean {
    const d = document as FullscreenDoc;
    return Boolean(document.fullscreenEnabled || d.webkitFullscreenEnabled);
  }

  get isFullscreen(): boolean {
    const d = document as FullscreenDoc;
    return Boolean(document.fullscreenElement || d.webkitFullscreenElement);
  }

  isPortrait(): boolean {
    const w = window.visualViewport?.width ?? window.innerWidth;
    const h = window.visualViewport?.height ?? window.innerHeight;
    return h > w;
  }

  /** Phones (small screens) also need landscape for menus; tablets may use portrait menus. */
  get isSmallScreen(): boolean {
    return Math.min(window.innerWidth, window.innerHeight) < 600;
  }

  onBlockedChange(fn: (blocked: boolean) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  setMode(mode: ScreenMode): void {
    this.mode = mode;
    this.pauseBtn.hidden = mode !== 'game';
    this.refresh();
  }

  onPauseClick(fn: () => void): void {
    this.pauseBtn.onclick = (e) => { e.preventDefault(); fn(); };
  }

  async enterFullscreenLandscape(): Promise<void> {
    if (!this.isTouch) return;
    try {
      if (!this.isFullscreen && this.fullscreenSupported) {
        const el = document.documentElement as FullscreenEl;
        if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
        else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
      }
    } catch { /* user agent refused - fine, keep playing in the browser */ }
    try {
      const o = screen.orientation as LockableOrientation | undefined;
      if (o?.lock) await o.lock('landscape');
    } catch { /* orientation lock unsupported (iOS, desktop) */ }
    this.scheduleRefresh();
  }

  async toggleFullscreen(): Promise<void> {
    const d = document as FullscreenDoc;
    try {
      if (this.isFullscreen) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else await d.webkitExitFullscreen?.();
      } else {
        const el = document.documentElement as FullscreenEl;
        if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
        else await el.webkitRequestFullscreen?.();
        if (this.isTouch) {
          try { await (screen.orientation as LockableOrientation | undefined)?.lock?.('landscape'); } catch { /* ignore */ }
        }
      }
    } catch { /* ignore */ }
    this.scheduleRefresh();
  }

  private updateFsIcon(): void {
    const img = this.fsBtn.querySelector('img');
    if (img) img.src = this.isFullscreen ? './assets/kidsgui/fullscreen_exit.png' : './assets/kidsgui/fullscreen.png';
    this.fsBtn.setAttribute('aria-label', this.isFullscreen ? 'Exit full screen' : 'Full screen');
  }

  private scheduleRefresh(): void {
    this.refresh();
    // iOS reports the final size a little later after rotation / toolbar changes.
    if (this.refreshTimer !== null) window.clearTimeout(this.refreshTimer);
    this.refreshTimer = window.setTimeout(() => { this.refresh(); this.refreshTimer = null; }, 350);
  }

  /** Resize the game (not just the canvas) so it always fills the screen without distortion. */
  fitGameSize(): void {
    const parent = document.getElementById('game');
    const w = parent?.clientWidth || window.innerWidth;
    const h = parent?.clientHeight || window.innerHeight;
    const size = computeGameSize(w, h);
    const scale = this.game.scale;
    if (size.width !== scale.width || size.height !== scale.height) scale.setGameSize(size.width, size.height);
  }

  refresh(): void {
    const h = window.visualViewport?.height ?? window.innerHeight;
    document.documentElement.style.setProperty('--app-height', `${Math.round(h)}px`);
    this.fitGameSize();
    const needsLandscape = this.isTouch && this.isPortrait() && (this.mode === 'game' || this.isSmallScreen);
    if (needsLandscape !== this.blocked) {
      this.blocked = needsLandscape;
      this.overlay.hidden = !needsLandscape;
      for (const fn of this.listeners) fn(needsLandscape);
    }
    this.game.scale.refresh();
  }
}
