import type { Spot } from '@/rules/types';

/** One screen of the game. The engine runs one at a time. New minigames plug in here. */
export interface Mode {
  enter?(): void;
  exit?(): void;
  update(dt: number, time: number): void;
  /** Where the sun's shadow should be sharp. */
  focus(): Spot;
  pointerDown?(e: PointerEvent): void;
  pointerMove?(e: PointerEvent): void;
  pointerUp?(e: PointerEvent): void;
  keyDown?(code: string): void;
}
