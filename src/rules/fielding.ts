import { BOUNDARY, GRAVITY } from './pitch';
import { clamp, type Rng } from './random';
import type { Spot, Vec3 } from './types';

export const STEPS_PER_SECOND = 60;
const REACTION = 0.4;
const REACH = 0.8;
/** Batters set off after RUN_START seconds and need RUN_TIME for each run. */
const RUN_START = 0.35;
const RUN_TIME = 1.75;

/** At most this many fielders may stand outside the inner circle. */
export const MAX_DEEP = 5;
export const INNER_CIRCLE = 30.5;
export const isDeep = (s: Spot) => Math.hypot(s.x, s.z) > INNER_CIRCLE;
export const isLegalField = (field: readonly Spot[]) => field.length === 8 && field.filter(isDeep).length <= MAX_DEEP && field.every((s) => Math.hypot(s.x, s.z) < BOUNDARY);

export interface PathPoint extends Vec3 { speed: number }
export interface Flight {
  path: PathPoint[];
  /** Step of the first bounce, or -1. */
  firstBounce: number;
  /** Step at which the ball crosses the rope, or -1. */
  ropeStep: number;
}

/** The whole path is worked out at the moment of the hit, and the screen then plays it back. */
export function traceFlight(from: Vec3, velocity: Vec3): Flight {
  const dt = 1 / STEPS_PER_SECOND;
  const path: PathPoint[] = [];
  let { x, z } = from;
  let y = Math.max(from.y, 0.15);
  let { x: vx, y: vy, z: vz } = velocity;
  let firstBounce = -1;
  let ropeStep = -1;

  for (let step = 0; step < 9 * STEPS_PER_SECOND; step++) {
    path.push({ x, y, z, speed: Math.hypot(vx, vy, vz) });
    if (ropeStep < 0 && Math.hypot(x, z) > BOUNDARY) ropeStep = step;
    if (ropeStep >= 0 && step > ropeStep + 100) break;
    vy -= GRAVITY * dt;
    x += vx * dt;
    y += vy * dt;
    z += vz * dt;
    if (y >= 0.1) continue;
    y = 0.1;
    if (firstBounce < 0) firstBounce = step;
    if (vy < -1.2) {
      vy *= -0.45;
      vx *= 0.78;
      vz *= 0.78;
    } else {
      vy = 0;
      const speed = Math.hypot(vx, vz);
      if (speed < 0.25) break;
      const keep = Math.max(0, speed - 2.4 * dt) / speed;
      vx *= keep;
      vz *= keep;
    }
  }
  return { path, firstBounce, ropeStep };
}

export interface Pickup { fielder: number; time: number; point: PathPoint; inTheAir: boolean; distance: number }

function findPickup(flight: Flight, fielders: readonly Spot[], speed: number): Pickup | null {
  const { path, firstBounce, ropeStep } = flight;
  const last = ropeStep >= 0 ? ropeStep : path.length;
  for (let step = 9; step < last; step++) {
    const point = path[step]!;
    if (point.y > 2.5) continue;
    const time = step / STEPS_PER_SECOND;
    let best = -1;
    let bestDistance = Infinity;
    fielders.forEach((f, i) => {
      const distance = Math.hypot(f.x - point.x, f.z - point.z);
      if (distance - REACH <= speed * Math.max(0, time - REACTION) && distance < bestDistance) {
        best = i;
        bestDistance = distance;
      }
    });
    if (best >= 0) return { fielder: best, time, point, inTheAir: firstBounce < 0 || step < firstBounce, distance: bestDistance };
  }
  if (ropeStep >= 0) return null;

  const point = path[last - 1]!; // the ball has stopped, so the nearest fielder walks over
  let best = 0;
  let distance = Infinity;
  fielders.forEach((f, i) => {
    const d = Math.hypot(f.x - point.x, f.z - point.z);
    if (d < distance) { best = i; distance = d; }
  });
  return { fielder: best, time: Math.max((last - 1) / STEPS_PER_SECOND, REACTION + distance / speed), point, inTheAir: false, distance };
}

export type PlayResult =
  | { kind: 'boundary'; runs: 4 | 6; endTime: number }
  | { kind: 'caught'; runs: 0; pickup: Pickup; endTime: number }
  | { kind: 'fielded'; runs: number; dropped: boolean; pickup: Pickup; endTime: number };

export function resolvePlay(rng: Rng, flight: Flight, fielders: readonly Spot[], fieldSpeed: number, hands: number): PlayResult {
  const pickup = findPickup(flight, fielders, fieldSpeed);
  if (!pickup) {
    const { firstBounce, ropeStep } = flight;
    const six = firstBounce < 0 || firstBounce >= ropeStep;
    return { kind: 'boundary', runs: six ? 6 : 4, endTime: ropeStep / STEPS_PER_SECOND + 0.7 };
  }
  const { point, time } = pickup;
  let endTime = time + 0.5 + Math.hypot(point.x, Math.abs(point.z) - 8) / 24;
  let dropped = false;
  if (pickup.inTheAir) {
    const chance = clamp(hands - Math.max(0, point.speed - 15) * 0.022 - (pickup.distance > 10 ? 0.12 : 0), 0.3, 0.97);
    if (rng() < chance) return { kind: 'caught', runs: 0, pickup, endTime: time + 0.5 };
    dropped = true;
    endTime += 1.4;
  }
  return { kind: 'fielded', dropped, pickup, endTime, runs: clamp(Math.floor((endTime - RUN_START) / RUN_TIME), 0, 3) };
}
