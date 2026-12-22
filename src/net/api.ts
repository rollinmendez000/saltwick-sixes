import type { SaveData } from '@/state/save';
import type { BoardEntry, BoardRow } from './protocol';

/** Set VITE_SERVER_URL when building to switch the online features on. Without it the game hides them. */
export const SERVER = ((import.meta.env.VITE_SERVER_URL as string | undefined) ?? '').replace(/\/$/, '');
export const isOnline = SERVER !== '';

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(SERVER + path, { ...init, headers: init?.body ? { 'Content-Type': 'application/json' } : undefined, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`${response.status}`);
  return (await response.json()) as T;
}
export const createRoom = (overs: number) => call<{ code: string }>('/rooms', { method: 'POST', body: JSON.stringify({ overs }) });
export const roomSocket = (code: string) => new WebSocket(`${SERVER.replace(/^http/, 'ws')}/rooms/${code}/ws`);
export const readBoard = (day: string, playerId: string) => call<BoardRow[]>(`/daily/${day}/read`, { method: 'POST', body: JSON.stringify({ playerId }) });
export const postScore = (day: string, entry: BoardEntry) => call<BoardRow[]>(`/daily/${day}`, { method: 'POST', body: JSON.stringify(entry) });
export const readVault = async (code: string) => (await call<{ data: SaveData | null }>('/saves/read', { method: 'POST', body: JSON.stringify({ code }) })).data;
export const writeVault = (code: string, data: SaveData) => call('/saves', { method: 'PUT', body: JSON.stringify({ code, data }) });
