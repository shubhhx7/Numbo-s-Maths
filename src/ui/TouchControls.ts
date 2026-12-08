/**
 * DOM-based multitouch controls. Using real DOM elements gives reliable CSS-pixel
 * sizing (>= 64px), safe-area spacing and independent pointer tracking:
 * the left thumb can slide between left/right while the right thumb jumps.
 */
export class TouchControls {
  left = false;
  right = false;
  jumpHeld = false;
  private jumpQueued = false;
  private movePointers = new Map<number, 'left' | 'right'>();
  private jumpPointers = new Set<number>();
  private root: HTMLElement;
  private moveZone: HTMLElement;
  private jumpBtn: HTMLElement;
  private leftBtn: HTMLElement;
  private rightBtn: HTMLElement;
  private enabled = false;
  /** True once the player has touched the screen (used for hybrid laptops). */
  touchUsed = false;

  constructor() {
    this.root = document.getElementById('touch-controls')!;
    this.moveZone = document.getElementById('touch-move')!;
    this.jumpBtn = document.getElementById('touch-jump')!;
    this.leftBtn = this.moveZone.querySelector('.touch-left')!;
    this.rightBtn = this.moveZone.querySelector('.touch-right')!;

    const onMove = (e: PointerEvent) => {
      if (!this.enabled) return;
      e.preventDefault();
      const rect = this.moveZone.getBoundingClientRect();
      const side = e.clientX < rect.left + rect.width / 2 ? 'left' : 'right';
      this.movePointers.set(e.pointerId, side);
      this.syncMove();
    };
    this.moveZone.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      try { this.moveZone.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      onMove(e);
    });
    this.moveZone.addEventListener('pointermove', (e) => { if (this.movePointers.has(e.pointerId)) onMove(e); });
    const endMove = (e: PointerEvent) => { this.movePointers.delete(e.pointerId); this.syncMove(); };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.moveZone.addEventListener(ev, endMove);

    this.jumpBtn.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      try { this.jumpBtn.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      this.jumpPointers.add(e.pointerId);
      this.jumpQueued = true;
      this.syncJump();
    });
    const endJump = (e: PointerEvent) => { this.jumpPointers.delete(e.pointerId); this.syncJump(); };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.jumpBtn.addEventListener(ev, endJump);

    // Never leave a button stuck down.
    window.addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
    window.addEventListener('touchstart', () => { this.touchUsed = true; }, { passive: true, capture: true });
    // Prevent long-press menus / double-tap zoom on the controls.
    for (const el of [this.moveZone, this.jumpBtn]) el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private syncMove(): void {
    const sides = [...this.movePointers.values()];
    this.left = sides.includes('left');
    this.right = sides.includes('right');
    this.leftBtn.classList.toggle('active', this.left);
    this.rightBtn.classList.toggle('active', this.right);
  }

  private syncJump(): void {
    this.jumpHeld = this.jumpPointers.size > 0;
    this.jumpBtn.classList.toggle('active', this.jumpHeld);
  }

  consumeJump(): boolean {
    const q = this.jumpQueued;
    this.jumpQueued = false;
    return q;
  }

  setVisible(visible: boolean): void {
    this.enabled = visible;
    this.root.hidden = !visible;
    if (!visible) this.releaseAll();
  }

  get visible(): boolean {
    return this.enabled;
  }

  releaseAll(): void {
    this.movePointers.clear();
    this.jumpPointers.clear();
    this.jumpQueued = false;
    this.syncMove();
    this.syncJump();
  }
}
