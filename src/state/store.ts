import { create } from 'zustand';
import type { BowlKind } from '@/rules/types';
import { browserStorage, newSave, type SaveData, type SaveStorage } from './save';

export interface DialogOption { label: string; onPick?: () => void; disabled?: boolean; quiet?: boolean }
export interface Dialog { speaker: string; text: string; options: DialogOption[] }
export interface MatchHud {
  score: string; info: string; log: string[]; hint: string;
  role: 'bat' | 'bowl'; inTheAir: boolean; bowlKind: BowlKind; bowlStep: 'aim' | 'meter' | 'locked' | 'live';
  /** Null when the batters are not taking calls. */
  run: 'ready' | 'running' | 'again' | null;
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
  fading: boolean;
}

/** The one place where the 3D engine and the React interface meet. */
export const useGame = create<GameState>(() => ({
  screen: 'loading', save: newSave(), goal: { title: '', detail: '' }, nearby: null, dialog: null, menuOpen: false, callout: null, match: null, stick: null, fading: false,
}));
export const game = useGame.getState;
export const setGame = useGame.setState;
export const isPaused = () => game().dialog !== null || game().menuOpen;

let storage: SaveStorage = browserStorage;
export async function loadSave(from: SaveStorage = browserStorage) {
  storage = from;
  setGame({ save: { ...newSave(), ...(await storage.load()) } });
}
export function updateSave(patch: Partial<SaveData>) {
  const save = { ...game().save, ...patch };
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

let calloutId = 0;
export function callout(big: string, small = '', seconds = 1.6) {
  const id = ++calloutId;
  setGame({ callout: { id, big, small } });
  setTimeout(() => { if (game().callout?.id === id) setGame({ callout: null }); }, seconds * 1000);
}
