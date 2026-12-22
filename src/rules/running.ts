/** Runs called by the player. Times are seconds since the ball was hit. */
export interface Running { completed: number; startedAt: number | null; again: boolean }

export const RUN_SECONDS = 1.65;
/** A batter this far through a run can dive and make it. */
const DIVE = 0.88;

export const noRuns = (): Running => ({ completed: 0, startedAt: null, again: false });

/** Sets off, or while running, switches "go again" on or off. */
export function callRun(r: Running, time: number): Running {
  return r.startedAt === null ? { ...r, startedAt: time } : { ...r, again: !r.again };
}
export function advanceRuns(r: Running, time: number): Running {
  if (r.startedAt === null || time < r.startedAt + RUN_SECONDS) return r;
  const arrived = r.startedAt + RUN_SECONDS;
  return advanceRuns({ completed: r.completed + 1, startedAt: r.again ? arrived : null, again: false }, time);
}
/** Lengths of the pitch covered so far, for example 1.5 halfway through the second run. */
export const runProgress = (r: Running, time: number) => r.completed + (r.startedAt === null ? 0 : Math.max(0, (time - r.startedAt) / RUN_SECONDS));

/** What the runs are worth when the ball gets back to the stumps. */
export function finishRuns(r: Running, ballBack: number): { runs: number; runOut: boolean } {
  const now = advanceRuns(r, ballBack);
  if (now.startedAt === null) return { runs: now.completed, runOut: false };
  const safe = (ballBack - now.startedAt) / RUN_SECONDS >= DIVE;
  return { runs: now.completed + (safe ? 1 : 0), runOut: !safe };
}
