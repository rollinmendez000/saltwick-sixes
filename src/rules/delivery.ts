import { GRAVITY, HIT_Z, RELEASE, STUMP_HALF_WIDTH, STUMP_HEIGHT, STUMPS_Z, WIDE_LINE } from './pitch';
import { bell, between, clamp, pick, type Rng } from './random';
import type { BowlKind, BowlPlan, TeamSkill, Vec3 } from './types';

export interface Delivery {
  at(time: number): Vec3;
  bounceTime: number;
  hitTime: number;
  stumpsTime: number;
  isWide: boolean;
  hitsStumps: boolean;
}

export const PACE: Record<BowlKind, number> = { quick: 1, cutter: 0.91, looper: 0.72, yorker: 1.02, bouncer: 1.05 };

export function createDelivery({ kind, bounceX, bounceZ, speed, swing, turn }: BowlPlan): Delivery {
  const bounceTime = (bounceZ - RELEASE.z) / speed;
  const vx = (bounceX - RELEASE.x) / bounceTime;
  const vy = (0.1 - RELEASE.y + 0.5 * GRAVITY * bounceTime ** 2) / bounceTime;
  const speedAfter = speed * 0.86;
  const lift = 0.5 + 0.04 * Math.max(0, 5 - bounceZ) + (kind === 'bouncer' ? 0.13 : 0); // shorter balls climb more
  const vyAfter = -(vy - GRAVITY * bounceTime) * lift;
  const vxAfter = vx * 0.6 + turn;

  const at = (time: number): Vec3 => {
    if (time < bounceTime) {
      return {
        x: RELEASE.x + vx * time + swing * Math.sin((time / bounceTime) * Math.PI),
        y: RELEASE.y + vy * time - 0.5 * GRAVITY * time ** 2,
        z: RELEASE.z + speed * time,
      };
    }
    const s = time - bounceTime;
    return {
      x: bounceX + vxAfter * s,
      y: Math.max(0.1, 0.1 + vyAfter * s - 0.5 * GRAVITY * s ** 2),
      z: bounceZ + speedAfter * s,
    };
  };

  const hitTime = bounceTime + (HIT_Z - bounceZ) / speedAfter;
  const stumpsTime = bounceTime + (STUMPS_Z - bounceZ) / speedAfter;
  const end = at(stumpsTime);
  return {
    at, bounceTime, hitTime, stumpsTime,
    isWide: Math.abs(at(hitTime).x) > WIDE_LINE,
    hitsStumps: Math.abs(end.x) < STUMP_HALF_WIDTH && end.y < STUMP_HEIGHT,
  };
}

/** What a computer bowler decides to bowl. */
export function planRivalDelivery(rng: Rng, { pace, tricks }: Pick<TeamSkill, 'pace' | 'tricks'>): BowlPlan {
  const kind = rng() < tricks ? pick(rng, ['yorker', 'bouncer'] as const) : pick(rng, ['quick', 'quick', 'cutter', 'looper'] as const);
  const side = pick(rng, [-1, 1]);
  return {
    kind,
    speed: pace * PACE[kind],
    bounceX: clamp(bell(rng) * 0.32 + 0.12, -0.55, 0.75),
    bounceZ: kind === 'yorker' ? between(rng, 6, 7) : kind === 'bouncer' ? between(rng, -1.2, 0) : between(rng, 1.2, 6.2),
    swing: kind === 'quick' ? between(rng, -0.15, 0.15) : 0,
    turn: kind === 'looper' ? side * between(rng, 0.8, 1.7) : kind === 'cutter' ? side * between(rng, 0.4, 0.9) : 0,
  };
}

/** Yorkers and bouncers have a length of their own, so only their line is aimed. */
export const FIXED_LENGTH: Partial<Record<BowlKind, number>> = { yorker: 6.8, bouncer: -0.6 };

/** The player's delivery. Accuracy runs from 0 to 1 and comes from the release meter. */
export function planPlayerDelivery(rng: Rng, kind: BowlKind, aimX: number, aimZ: number, accuracy: number): BowlPlan {
  const miss = 1 - accuracy;
  const towardsMiddle = aimX > 0.1 ? -1 : 1;
  return {
    kind,
    speed: 17 * PACE[kind],
    bounceX: aimX + bell(rng) * miss * 0.42,
    // A yorker that misses its length lands shorter, where it is easy to hit.
    bounceZ: kind === 'yorker' ? clamp(6.8 - Math.abs(bell(rng)) * miss * 1.8, 4.8, 7) : clamp((FIXED_LENGTH[kind] ?? aimZ) + bell(rng) * miss * 2, -2, 6.6),
    swing: 0,
    turn: towardsMiddle * (kind === 'looper' ? 1.25 : kind === 'cutter' ? 0.6 : 0),
  };
}
