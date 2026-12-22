import { challengeFor, dayKey, type DailyChallenge } from '@/content/daily';
import { DIFFICULTIES, type Difficulty } from '@/content/difficulty';
import { findOutfit } from '@/content/outfits';
import { HOME_KIT, RIVALS, type Kit, type Rival } from '@/content/rivals';
import type { OnlineMatch } from '@/net/OnlineMatch';
import { createChase, createDuel, createMatch, type MatchState } from '@/rules';
import type { SaveData } from '@/state/save';

export const PRACTICE_TARGET = 12;
/** A place on the cup ladder, or one of the special matches. */
export type MatchChoice = number | 'practice' | 'daily' | 'duel' | 'online';
export interface Side { name: string; kit: Kit }

export interface MatchSetup {
  choice: MatchChoice;
  state: MatchState;
  /** The computer team: the opponents, or just the bowlers when two people play. */
  rival: Rival;
  difficulty: Difficulty;
  /** Who bats in each innings. */
  sides: { rivals: Side; player: Side };
  daily: DailyChallenge | null;
  online: OnlineMatch | null;
  /** When set, ball number n is the same every time it is bowled. */
  seed: number | null;
  /** No bought bats or gloves, so everybody plays on equal terms. */
  standardKit: boolean;
  countStats: boolean;
}

const SECOND_KIT: Kit = { shirt: '#4fc3a8', trim: '#0a4a59', cap: '#ffd84d' };

export function createSetup(choice: MatchChoice, save: SaveData, online: OnlineMatch | null, names: (string | null)[]): MatchSetup {
  const daily = choice === 'daily' ? challengeFor(dayKey()) : null;
  const difficulty = DIFFICULTIES[daily || choice === 'online' ? 'normal' : save.difficulty];
  const team = daily ? RIVALS[daily.rival]! : choice === 'practice' ? { ...RIVALS[0]!, pace: 13.5 } : choice === 'duel' ? RIVALS[1]! : choice === 'online' ? RIVALS[0]! : RIVALS[choice as number]!;
  const rival = { ...team, pace: team.pace * difficulty.pace, batting: team.batting * difficulty.rivalBatting };
  const setup: MatchSetup = {
    choice, rival, difficulty, daily, online: null,
    state: createMatch(team.overs),
    sides: { rivals: { name: team.name, kit: team.kit }, player: { name: 'Saltwick', kit: findOutfit(save.outfit) } },
    seed: null, standardKit: false, countStats: true,
  };
  if (daily) return { ...setup, state: createChase(daily.target, daily.balls, daily.wickets), seed: daily.seed, standardKit: true };
  if (choice === 'practice') return { ...setup, state: createChase(PRACTICE_TARGET, 6), countStats: false };
  if (choice === 'duel') {
    const [one, two] = save.duel.names;
    return { ...setup, state: createDuel(save.duel.overs), seed: Math.floor(Math.random() * 2 ** 31), sides: { rivals: { name: one, kit: HOME_KIT }, player: { name: two, kit: SECOND_KIT } }, standardKit: true, countStats: false };
  }
  if (choice === 'online' && online?.start) {
    const { first, seed, overs } = online.start;
    const side = (seat: number): Side => ({ name: names[seat] ?? 'Your friend', kit: seat === 0 ? HOME_KIT : SECOND_KIT });
    return { ...setup, state: createDuel(overs), online, seed, sides: { rivals: side(first), player: side(1 - first) }, standardKit: true, countStats: false };
  }
  return setup;
}
