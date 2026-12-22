import { bell, between, type Rng } from './random';
import type { BowlPlan, Hit, Shot, Spot, TeamSkill, Vec3 } from './types';

const WINDOWS: readonly [limit: number, quality: number][] = [[0.04, 1], [0.085, 0.86], [0.14, 0.62], [0.19, 0.36]];

const HIGH = 1.15;
const LOW = 0.36;

/** Names the shot, and says how well it suits the ball: 1 is right, lower costs power. */
export function judgeShot({ aim, inTheAir }: Pick<Shot, 'aim' | 'inTheAir'>, ball: Vec3): { name: string; fit: number } {
  const across = Math.sin(aim); // positive is to the right
  const forward = Math.cos(aim);
  const high = ball.y > HIGH;
  const low = ball.y < LOW;
  const drive = forward > 0.6;
  let name: string;
  if (drive) name = Math.abs(across) < 0.35 ? (inTheAir ? 'lofted drive' : 'straight drive') : across > 0 ? 'cover drive' : 'on drive';
  else if (forward < -0.3 && Math.abs(across) < 0.45 && inTheAir) name = 'ramp shot';
  else if (across > 0) name = forward < -0.3 ? 'late cut' : 'square cut';
  else if (high) name = forward < -0.3 ? 'hook' : 'pull';
  else name = forward < -0.3 ? 'glance' : 'sweep';

  let fit = 1;
  if (high && drive) fit = 0.75; // rising balls want a pull, hook or cut
  if (low && !drive) fit = 0.7; // full balls want a straight bat
  if ((ball.x > 0.45 && across < -0.5) || (ball.x < -0.35 && across > 0.5)) fit *= 0.8; // dragged across the line
  return { name, fit };
}

/** Turns a swing into a hit, or null for a miss. A bigger `room` forgives worse timing. */
export function playShot(rng: Rng, shot: Shot, ball: Vec3, power: number, room: number): Hit | null {
  const off = Math.abs(shot.early) / room;
  const base = WINDOWS.find(([limit]) => off < limit)?.[1];
  if (!base) return null;

  const { name, fit } = judgeShot(shot, ball);
  const quality = base * fit;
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
    shotName: name,
    quality,
    timing: base === 1 ? 'Perfect' : shot.early > 0 ? 'Early' : 'Late',
    velocity: { x: flat * Math.sin(angle), y: speed * Math.sin(lift), z: -flat * Math.cos(angle) },
  };
}

/** The angle from a shot's direction to the nearest fielder, seen from the batter. */
function gapAt(aim: number, field: readonly Spot[]) {
  return Math.min(Math.PI, ...field.map((f) => {
    const d = Math.abs(aim - Math.atan2(f.x, 8 - f.z));
    return Math.min(d, Math.PI * 2 - d);
  }));
}

export interface RivalShot extends Shot { power: number }

/** How a computer batter answers the player's delivery. Good length, line and variety make it harder. */
export function planRivalShot(rng: Rng, ball: BowlPlan, accuracy: number, repeats: number, team: TeamSkill, ballsLeft: number, field: readonly Spot[] = []): RivalShot {
  const length = ball.kind === 'yorker' ? 1.25 * Math.exp(-(((ball.bounceZ - 6.8) / 0.5) ** 2)) : ball.kind === 'bouncer' ? 1.05 : Math.exp(-(((ball.bounceZ - 4.6) / 2.4) ** 2));
  const line = Math.exp(-(((ball.bounceX - 0.12) / 0.34) ** 2));
  const difficulty = 0.5 * length + 0.3 * line + 0.45 * accuracy - 0.13 * Math.min(3, repeats) + (ball.kind === 'looper' ? 0.05 : 0);
  const spread = (0.03 + 0.078 * Math.max(0, difficulty)) / team.batting;

  if (difficulty > 0.8 && rng() < 0.3) {
    return { early: bell(rng) * spread * 0.7, aim: between(rng, -0.4, 0.4), inTheAir: false, power: 0.42 };
  }
  if (ball.kind === 'bouncer') { // hooks and pulls, often in the air
    const up = rng() < 0.35 + team.aggression * 0.6;
    return { early: bell(rng) * spread, aim: between(rng, -2.3, -1.1), inTheAir: up, power: team.power * 0.84 };
  }
  const inTheAir = rng() < team.aggression + (ballsLeft < 4 ? 0.2 : 0);
  const tryAim = () => (ball.bounceX > 0.4 ? between(rng, 0.2, 1.7) : ball.bounceX < -0.2 ? between(rng, -1.7, -0.2) : between(rng, -1.3, 1.3));
  let aim = tryAim();
  for (let i = 1; i < Math.floor(0.4 + team.batting); i++) { // better batters look for the gaps
    const other = tryAim();
    if (gapAt(other, field) > gapAt(aim, field)) aim = other;
  }
  return { early: bell(rng) * spread, aim, inTheAir, power: team.power * (inTheAir ? 1 : 0.95) };
}
