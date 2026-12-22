export type DifficultyId = 'easy' | 'normal' | 'hard';
export interface Difficulty {
  name: string; blurb: string;
  /** Multipliers for rival bowling speed, the player's timing window, rival batting and coins won. */
  pace: number; room: number; rivalBatting: number; coins: number;
  /** Batters judge their own runs, so nobody is run out. */
  autoRun: boolean;
}
export const DIFFICULTIES: Record<DifficultyId, Difficulty> = {
  easy: { name: 'Easy', blurb: 'Slower bowling, more time to swing, and your batters run by themselves.', pace: 0.8, room: 1.45, rivalBatting: 0.8, coins: 1, autoRun: true },
  normal: { name: 'Normal', blurb: 'You call the runs, so watch out for run-outs.', pace: 1, room: 1, rivalBatting: 1, coins: 1, autoRun: false },
  hard: { name: 'Hard', blurb: 'Faster bowling, sharper rivals, and half as many coins again.', pace: 1.1, room: 0.85, rivalBatting: 1.15, coins: 1.5, autoRun: false },
};
export const DIFFICULTY_IDS = Object.keys(DIFFICULTIES) as DifficultyId[];
