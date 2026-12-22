import type { BallResult, MatchState } from './match';

export interface Stats {
  matches: number; wins: number;
  runs: number; balls: number; fours: number; sixes: number; perfects: number; highScore: number;
  wickets: number; hatTricks: number; bestWickets: number; bestConceded: number;
}
export const noStats = (): Stats => ({ matches: 0, wins: 0, runs: 0, balls: 0, fours: 0, sixes: 0, perfects: 0, highScore: 0, wickets: 0, hatTricks: 0, bestWickets: 0, bestConceded: 0 });

export function afterBatting(s: Stats, ball: BallResult, perfect: boolean): Stats {
  const runs = ball.kind === 'wide' ? 0 : (ball.runs ?? 0);
  const hit = ball.kind === 'runs' ? runs : 0;
  return { ...s, balls: s.balls + 1, runs: s.runs + runs, fours: s.fours + (hit === 4 ? 1 : 0), sixes: s.sixes + (hit === 6 ? 1 : 0), perfects: s.perfects + (perfect ? 1 : 0) };
}
/** log is the innings so far, including this ball. */
export function afterBowling(s: Stats, log: readonly string[]): Stats {
  if (log.at(-1) !== 'W') return s;
  const last = log.filter((b) => b !== 'wd').slice(-3);
  return { ...s, wickets: s.wickets + 1, hatTricks: s.hatTricks + (last.length === 3 && last.every((b) => b === 'W') ? 1 : 0) };
}
export function afterMatch(s: Stats, m: MatchState): Stats {
  const next = { ...s, matches: s.matches + 1, wins: s.wins + (m.status === 'won' ? 1 : 0), highScore: Math.max(s.highScore, m.player.runs) };
  if (m.format !== 'cup') return next;
  const { wickets, runs } = m.rivals;
  const better = wickets > s.bestWickets || (wickets === s.bestWickets && wickets > 0 && runs < s.bestConceded);
  return better ? { ...next, bestWickets: wickets, bestConceded: runs } : next;
}
