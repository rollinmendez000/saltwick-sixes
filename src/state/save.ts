import type { DailyRecord } from '@/content/daily';
import type { DifficultyId } from '@/content/difficulty';
import type { ErrandId } from '@/content/errands';
import { newNickname } from '@/content/nicknames';
import { noStats, type Stats } from '@/rules/stats';
import type { Spot } from '@/rules/types';

export interface SaveData {
  version: 1;
  coins: number;
  bat: number;
  gloves: boolean;
  boots: boolean;
  beaten: number;
  practised: boolean;
  metNell: boolean;
  balls: number[];
  errands: ErrandId[];
  muted: boolean;
  difficulty: DifficultyId;
  daily: DailyRecord;
  stats: Stats;
  trophies: string[];
  outfit: string;
  outfits: string[];
  /** The player's own field, once they have moved somebody. */
  field: Spot[] | null;
  replays: boolean;
  graphics: GraphicsLevel;
  duel: { names: [string, string]; overs: number };
  /** Used only online. */
  nickname: string;
  playerId: string;
  updatedAt: number;
}
export type GraphicsLevel = 'auto' | 'high' | 'light';
const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
export const newSave = (): SaveData => ({ version: 1, coins: 0, bat: 0, gloves: false, boots: false, beaten: 0, practised: false, metNell: false, balls: [], errands: [], muted: false, difficulty: 'normal', daily: { lastWon: null, streak: 0 },
  stats: noStats(), trophies: [], outfit: 'club', outfits: ['club'], field: null, replays: true, graphics: 'auto',
  duel: { names: ['Player 1', 'Player 2'], overs: 2 }, nickname: newNickname(), playerId: randomId(), updatedAt: 0,
});

/** Swap this for an API client to get accounts and cloud saves. Nothing else has to change. */
export interface SaveStorage { load(): Promise<Partial<SaveData> | null>; store(data: SaveData): Promise<void> }

const KEY = 'saltwick-sixes';
export const browserStorage: SaveStorage = {
  async load() {
    try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<SaveData> | null; } catch { return null; }
  },
  async store(data) {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* private browsing: play on without saving */ }
  },
};
