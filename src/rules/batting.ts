import { bell, between, type Rng } from './random';
import type { BowlPlan, Hit, Shot, TeamSkill, Vec3 } from './types';

const WINDOWS: readonly [limit: number, quality: number][] = [[0.04, 1], [0.085, 0.86], [0.14, 0.62], [0.19, 0.36]];

/** Turns a swing into a hit, or null for a miss. A bigger `room` forgives worse timing. */
export function playShot(rng: Rng, shot: Shot, ball: Vec3, power: number, room: number): Hit | null {
  const off = Math.abs(shot.early) / room;
  const base = WINDOWS.find(([limit]) => off < limit)?.[1];
  if (!base) return null;

  const across = Math.sin(shot.aim);
  const againstTheLine = (ball.x > 0.45 && across < -0.5) || (ball.x < -0.35 && across > 0.5);
  const quality = base * (againstTheLine ? 0.8 : 1);
  let angle = shot.aim - shot.early * 2.4 + bell(rng) * 0.05; // early drags it left, late slices it right
  let speed: number;
  let lift: number;

  if (quality < 0.4) {
    angle += between(rng, -1.5, 1.5);
    speed = between(rng, 8, 14);
    lift = between(rng, 0.05, 0.9);
  } else if (shot.inTheAir) {
    speed = 22.6 * power * (0.55 + 0.45 * quality);
    lift = 0.68 + between(rng, -0.04, 0.04) + (1 - quality) * between(rng, 0, 0.7);
  } else {
    speed = 26 * power * (0.35 + 0.65 * quality);
    lift = quality > 0.7 ? 0.05 : between(rng, 0.03, 0.34);
  }

  const flat = speed * Math.cos(lift);
  return {
    quality,
    timing: base === 1 ? 'Perfect' : shot.early > 0 ? 'Early' : 'Late',
    velocity: { x: flat * Math.sin(angle), y: speed * Math.sin(lift), z: -flat * Math.cos(angle) },
  };
}

export interface RivalShot extends Shot { power: number }

/** How a computer batter answers the player's delivery. Good length, line and variety make it harder. */
export function planRivalShot(rng: Rng, ball: BowlPlan, accuracy: number, repeats: number, team: TeamSkill, ballsLeft: number): RivalShot {
  const length = Math.exp(-(((ball.bounceZ - 4.6) / 2.4) ** 2));
  const line = Math.exp(-(((ball.bounceX - 0.12) / 0.34) ** 2));
  const difficulty = 0.5 * length + 0.3 * line + 0.45 * accuracy - 0.13 * Math.min(3, repeats) + (ball.kind === 'looper' ? 0.05 : 0);
  const spread = (0.03 + 0.078 * Math.max(0, difficulty)) / team.batting;

  if (difficulty > 0.8 && rng() < 0.3) {
    return { early: bell(rng) * spread * 0.7, aim: between(rng, -0.4, 0.4), inTheAir: false, power: 0.42 };
  }
  const inTheAir = rng() < team.aggression + (ballsLeft < 4 ? 0.2 : 0);
  const aim = ball.bounceX > 0.4 ? between(rng, 0.2, 1.7) : ball.bounceX < -0.2 ? between(rng, -1.7, -0.2) : between(rng, -1.3, 1.3);
  return { early: bell(rng) * spread, aim, inTheAir, power: team.power * (inTheAir ? 1 : 0.95) };
}
