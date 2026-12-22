import { create } from 'zustand';
import type { BowlKind } from '@/rules/types';
import { TROPHIES, TROPHY_COINS, nextTrophy } from '@/content/trophies';
import { cloudStorage, getCloudCode } from './cloud';
import { browserStorage, newSave, type SaveData, type SaveStorage } from './save';

export interface DialogOption { label: string; onPick?: () => void; disabled?: boolean; quiet?: boolean }
export interface Dialog { speaker: string; text: string; options: DialogOption[] }
export interface MatchHud {
  score: string; info: string; log: string[]; hint: string;
  role: 'bat' | 'bowl' | 'watch'; inTheAir: boolean; bowlKind: BowlKind; bowlStep: 'aim' | 'meter' | 'locked' | 'live';
  /** Null when the batters are not taking calls. */
  run: 'ready' | 'running' | 'again' | null;
  replay: boolean;
}
export interface OnlineState {
  code: string; status: 'connecting' | 'waiting' | 'playing' | 'lost'; seat: 0 | 1;
  names: (string | null)[]; here: boolean[]; rematch: boolean[]; problem: string | null;
}
interface GameState {
  screen: 'loading' | 'title' | 'town' | 'match' | 'unsupported';
  save: SaveData;
  goal: { title: string; detail: string };
  nearby: string | null;
  dialog: Dialog | null;
  menuOpen: boolean;
  callout: { id: number; big: string; small: string } | null;
  match: MatchHud | null;
  stick: { x: number; y: number } | null;
  fieldOpen: boolean;
  online: OnlineState | null;
  fading: boolean;
}

/** The one place where the 3D engine and the React interface meet. */
export const useGame = create<GameState>(() => ({
  screen: 'loading', save: newSave(), goal: { title: '', detail: '' }, nearby: null, dialog: null, menuOpen: false, callout: null, match: null, stick: null, fieldOpen: false, online: null, fading: false,
}));
export const game = useGame.getState;
export const setGame = useGame.setState;
export const isPaused = () => game().dialog !== null || game().menuOpen || game().fieldOpen;

let storage: SaveStorage = browserStorage;
const defaultStorage = () => { const code = getCloudCode(); return code ? cloudStorage(code) : browserStorage; };
export async function loadSave(from: SaveStorage = defaultStorage()) {
  storage = from;
  const fresh = newSave();
  const saved = await storage.load();
  setGame({ save: { ...fresh, ...saved, stats: { ...fresh.stats, ...saved?.stats } } });
  if (!saved?.playerId) updateSave({}); // keep the new player id and nickname
}
export function updateSave(patch: Partial<SaveData>) {
  const save = { ...game().save, ...patch, updatedAt: Date.now() };
  setGame({ save });
  void storage.store(save);
}
export function say(speaker: string, text: string, options: DialogOption[] = [{ label: 'OK' }]) {
  setGame({ dialog: { speaker, text, options }, nearby: null, stick: null });
}
export function pickOption(option: DialogOption) {
  setGame({ dialog: null });
  option.onPick?.();
}

/** Hands out one earned trophy, if there is one waiting. */
export function awardTrophy() {
  const { save } = game();
  const trophy = nextTrophy(save);
  if (!trophy) return false;
  updateSave({ trophies: [...save.trophies, trophy.id], coins: save.coins + TROPHY_COINS });
  callout(trophy.name, `Trophy ${save.trophies.length + 1} of ${TROPHIES.length}: ${trophy.how.toLowerCase()}. ${TROPHY_COINS} coins`, 3);
  return true;
}

let calloutId = 0;
export function callout(big: string, small = '', seconds = 1.6) {
  const id = ++calloutId;
  setGame({ callout: { id, big, small } });
  setTimeout(() => { if (game().callout?.id === id) setGame({ callout: null }); }, seconds * 1000);
}
