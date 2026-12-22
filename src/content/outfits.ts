import type { Kit } from './rivals';

export interface Outfit extends Kit { id: string; name: string; cost: number; /** Only for cup winners. */ champion?: boolean }
export const OUTFITS: readonly Outfit[] = [
  { id: 'club', name: 'Club kit', shirt: '#ff6246', trim: '#ffffff', cap: '#0a6c7a', cost: 0 },
  { id: 'deckhand', name: 'Deckhand stripes', shirt: '#f5fffb', trim: '#1f5f9a', cap: '#1f5f9a', cost: 40 },
  { id: 'lighthouse', name: 'Lighthouse red', shirt: '#d8412a', trim: '#f5fffb', cap: '#f5fffb', cost: 60 },
  { id: 'seaglass', name: 'Sea glass', shirt: '#4fc3a8', trim: '#0a4a59', cap: '#ffd84d', cost: 80 },
  { id: 'dusk', name: 'Harbour dusk', shirt: '#5b4a8c', trim: '#ff9fb6', cap: '#ff9fb6', cost: 100 },
  { id: 'golden', name: 'Tide Cup gold', shirt: '#f2b632', trim: '#fff6d6', cap: '#8a5a12', cost: 0, champion: true },
];
export const findOutfit = (id: string) => OUTFITS.find((o) => o.id === id) ?? OUTFITS[0]!;
