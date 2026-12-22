/** Scoring as a pure reducer: no drawing, no timers. The same code could run on a match server. */
export type BallResult = { kind: 'runs'; runs: number } | { kind: 'out'; runs?: number } | { kind: 'wide' };
export type MatchStatus = 'playing' | 'break' | 'won' | 'lost' | 'tied';

export interface Innings { runs: number; wickets: number; balls: number; log: string[] }
export interface MatchState {
  /** A 'chase' is one innings of batting towards a fixed target. */
  format: 'cup' | 'chase' | 'duel';
  /** In a duel two people play: 'rivals' is whoever bats first and 'player' is whoever chases. */
  ballsPerInnings: number;
  wicketLimit: number;
  innings: 'rivals' | 'player';
  rivals: Innings;
  player: Innings;
  target: number;
  status: MatchStatus;
}

const emptyInnings = (): Innings => ({ runs: 0, wickets: 0, balls: 0, log: [] });

export function createMatch(overs: number): MatchState {
  return { format: 'cup', ballsPerInnings: overs * 6, wicketLimit: 3, innings: 'rivals', rivals: emptyInnings(), player: emptyInnings(), target: 0, status: 'playing' };
}
export function createChase(target: number, balls: number, wickets = Infinity): MatchState {
  return { ...createMatch(0), format: 'chase', innings: 'player', ballsPerInnings: balls, wicketLimit: wickets, target };
}

export const createDuel = (overs: number): MatchState => ({ ...createMatch(overs), format: 'duel' });

export function applyBall(state: MatchState, ball: BallResult): MatchState {
  if (state.status !== 'playing') return state;
  const before = state[state.innings];
  const runs = ball.kind === 'wide' ? 1 : (ball.runs ?? 0);
  const now: Innings = {
    runs: before.runs + runs,
    wickets: before.wickets + (ball.kind === 'out' ? 1 : 0),
    balls: before.balls + (ball.kind === 'wide' ? 0 : 1),
    log: [...before.log, ball.kind === 'out' ? 'W' : ball.kind === 'wide' ? 'wd' : String(runs)],
  };
  const next = { ...state, [state.innings]: now };
  const finished = now.balls >= state.ballsPerInnings || now.wickets >= state.wicketLimit;
  if (state.innings === 'rivals') return finished ? { ...next, status: 'break', target: now.runs + 1 } : next;
  if (now.runs >= state.target) return { ...next, status: 'won' };
  if (!finished) return next;
  return { ...next, status: state.format !== 'chase' && now.runs === state.target - 1 ? 'tied' : 'lost' };
}

export function startChase(state: MatchState): MatchState {
  return state.status === 'break' ? { ...state, innings: 'player', status: 'playing' } : state;
}
export const ballsLeft = (s: MatchState) => s.ballsPerInnings - s[s.innings].balls;
export const runsNeeded = (s: MatchState) => Math.max(0, s.target - s.player.runs);
