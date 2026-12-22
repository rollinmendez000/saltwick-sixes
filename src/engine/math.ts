export { clamp, lerp } from '@/rules/random';
export const random = (lo = 0, hi = 1) => lo + Math.random() * (hi - lo);
export const choose = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
/** Shortest signed turn from b to a. */
export function turnBetween(a: number, b: number) {
  const d = (a - b) % (Math.PI * 2);
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
}
export const flatDistance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
export const prefersCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
