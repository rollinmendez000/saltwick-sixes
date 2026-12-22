import type { Mode } from '@/modes/Mode';

const KEYS = {
  left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
} as const;

/** Reads the keyboard and pointers and hands them to whichever mode is running. */
export class Input {
  touch = matchMedia('(pointer: coarse)').matches;
  private held = new Set<string>();
  private controller = new AbortController();

  constructor(canvas: HTMLCanvasElement, private mode: () => Mode | null) {
    const { signal } = this.controller;
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    canvas.addEventListener('pointerdown', (e) => {
      this.touch = e.pointerType !== 'mouse';
      try { canvas.setPointerCapture(e.pointerId); } catch { /* the pointer has already gone */ }
      this.mode()?.pointerDown?.(e);
    }, { signal });
    canvas.addEventListener('pointermove', (e) => this.mode()?.pointerMove?.(e), { signal });
    for (const type of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(type, (e) => this.mode()?.pointerUp?.(e), { signal });

    // Inside a dialog, Space and Enter belong to the focused button. Elsewhere Space belongs to the game.
    const forGame = (e: KeyboardEvent) => !(e.target instanceof HTMLElement && e.target.closest('[role=dialog]'));
    addEventListener('keydown', (e) => {
      if (!forGame(e) || e.metaKey || e.ctrlKey) return;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (this.held.has(e.code)) return;
      this.held.add(e.code);
      this.mode()?.keyDown?.(e.code);
    }, { signal });
    addEventListener('keyup', (e) => {
      if (e.code === 'Space' && forGame(e)) e.preventDefault();
      this.held.delete(e.code);
    }, { signal });
    addEventListener('blur', () => this.held.clear(), { signal });
  }

  private down(keys: readonly string[]) { return keys.some((k) => this.held.has(k)) ? 1 : 0; }
  /** Arrow keys or WASD as x (right) and y (up), each from -1 to 1. */
  direction() { return { x: this.down(KEYS.right) - this.down(KEYS.left), y: this.down(KEYS.up) - this.down(KEYS.down) }; }
  dispose() { this.controller.abort(); }
}
