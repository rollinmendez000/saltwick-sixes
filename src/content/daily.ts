import { between, pick, seeded } from '@/rules/random';
import { RIVALS } from './rivals';

/** The date decides everything about a challenge, so everybody gets the same one without a server. */
export interface DailyChallenge { key: string; seed: number; rival: number; balls: number; wickets: number; target: number }
export interface DailyRecord { lastWon: string | null; streak: number }

const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function dayBefore(key: string) {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  return dayKey(new Date(y, m - 1, d - 1, 12));
}

export function challengeFor(key: string): DailyChallenge {
  let seed = 2166136261;
  for (const c of key) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619) >>> 0;
  const rng = seeded(seed);
  const rival = Math.floor(rng() * RIVALS.length);
  const balls = pick(rng, [6, 9, 12]);
  const perBall = between(rng, 1.35, 1.85) - rival * 0.06;
  return { key, seed, rival, balls, wickets: balls === 6 ? 2 : 3, target: Math.round(balls * perBall) + 1 };
}
export const describeChallenge = (c: DailyChallenge) => `${c.target} runs from ${c.balls} balls against the ${RIVALS[c.rival]!.name}, with ${c.wickets} wickets to lose.`;

export const currentStreak = (r: DailyRecord, today: string) => (r.lastWon === today || r.lastWon === dayBefore(today) ? r.streak : 0);
export const recordWin = (r: DailyRecord, today: string): DailyRecord => (r.lastWon === today ? r : { lastWon: today, streak: currentStreak(r, today) + 1 });
export const dailyCoins = (streak: number) => 20 + Math.min(streak, 6) * 5;
