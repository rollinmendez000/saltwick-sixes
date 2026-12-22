import type { DailyRecord } from '@/content/daily';
import type { DifficultyId } from '@/content/difficulty';
import type { ErrandId } from '@/content/errands';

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
}
export const newSave = (): SaveData => ({ version: 1, coins: 0, bat: 0, gloves: false, boots: false, beaten: 0, practised: false, metNell: false, balls: [], errands: [], muted: false, difficulty: 'normal', daily: { lastWon: null, streak: 0 } });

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
