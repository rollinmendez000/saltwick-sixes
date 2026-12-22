import { choose } from '@/engine/math';

const LINES: Record<number, readonly string[]> = {
  0: ['Straight to the fielder', 'Tidy fielding', 'No run there'],
  1: ['Quick single', 'Pushed into the gap', 'Easy one'],
  2: ['Back for two', 'Good running'],
  3: ['Three! Great legs'],
  4: ['Races over the rope', 'Nobody was stopping that', 'Threaded the gap'],
  6: ['Into the crowd', 'Gone past the lamps', 'That one may need a boat'],
};
export const describeRuns = (runs: number) => choose(LINES[runs] ?? LINES[1]!);
export const headline = (runs: number) => (runs === 6 ? 'Six!' : runs === 4 ? 'Four!' : runs === 0 ? 'Dot ball' : runs === 1 ? '1 run' : `${runs} runs`);
