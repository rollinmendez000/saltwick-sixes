import type { SaveData } from '@/state/save';
import { ERRAND_IDS } from './errands';
import { RIVALS } from './rivals';
import { BATS } from './shop';
import { LOST_BALLS } from './town';

export interface Trophy { id: string; name: string; how: string; earned: (s: SaveData) => boolean }
export const TROPHY_COINS = 15;
export const TROPHIES: readonly Trophy[] = [
  { id: 'capped', name: 'Capped', how: 'Win your first match', earned: (s) => s.beaten >= 1 },
  { id: 'cup', name: 'High tide', how: 'Win the Tide Cup', earned: (s) => s.beaten >= RIVALS.length },
  { id: 'six', name: 'Into the sea', how: 'Hit your first six', earned: (s) => s.stats.sixes >= 1 },
  { id: 'sixes', name: 'Gull scarer', how: 'Hit 50 sixes', earned: (s) => s.stats.sixes >= 50 },
  { id: 'fours', name: 'Rope finder', how: 'Hit 50 fours', earned: (s) => s.stats.fours >= 50 },
  { id: 'timing', name: 'Sweet spot', how: 'Time 25 shots perfectly', earned: (s) => s.stats.perfects >= 25 },
  { id: 'thirty', name: 'Deep water', how: 'Score 30 in one innings', earned: (s) => s.stats.highScore >= 30 },
  { id: 'wickets', name: 'Stump collector', how: 'Take 30 wickets', earned: (s) => s.stats.wickets >= 30 },
  { id: 'hattrick', name: 'Hat-trick', how: 'Take three wickets in three balls', earned: (s) => s.stats.hatTricks >= 1 },
  { id: 'streak3', name: 'Regular', how: 'Win the daily challenge 3 days running', earned: (s) => s.daily.streak >= 3 },
  { id: 'streak7', name: 'Every tide', how: 'Win the daily challenge 7 days running', earned: (s) => s.daily.streak >= 7 },
  { id: 'errands', name: 'Good neighbour', how: 'Finish every errand', earned: (s) => ERRAND_IDS.every((id) => s.errands.includes(id)) },
  { id: 'balls', name: 'Beachcomber', how: 'Find every lost ball', earned: (s) => s.balls.length >= LOST_BALLS.length },
  { id: 'comet', name: 'Star gazer', how: 'Own the Comet bat', earned: (s) => s.bat >= BATS.length - 1 },
];
export const nextTrophy = (s: SaveData) => TROPHIES.find((t) => !s.trophies.includes(t.id) && t.earned(s));
