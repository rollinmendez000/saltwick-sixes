import type { Spot, TeamSkill } from '@/rules/types';

export interface Kit { shirt: string; trim: string; cap: string }
export interface Rival extends TeamSkill { id: string; name: string; intro: string; kit: Kit; overs: number; prize: number }

export const HOME_KIT: Kit = { shirt: '#ff6246', trim: '#ffffff', cap: '#0a6c7a' };

/** The cup ladder, easiest first. Add a team here and it appears in the game. */
export const RIVALS: readonly Rival[] = [
  { id: 'dock', name: 'Dock Hands', kit: { shirt: '#3b6fb5', trim: '#ffffff', cap: '#26456f' }, pace: 14.5, batting: 0.8, power: 1, aggression: 0.25, fieldSpeed: 5.4, tricks: 0, overs: 2, prize: 30, intro: 'They load crates all day and swing like it, too.' },
  { id: 'ferry', name: 'Ferry Crew', kit: { shirt: '#2f9e77', trim: '#e9fff3', cap: '#1c6049' }, pace: 16, batting: 1, power: 1.05, aggression: 0.3, fieldSpeed: 5.7, tricks: 0.08, overs: 2, prize: 40, intro: 'Always on time, so watch out for their bowling rhythm.' },
  { id: 'smoke', name: 'Smokehouse Sluggers', kit: { shirt: '#8a4b9e', trim: '#ffd84d', cap: '#56296b' }, pace: 17, batting: 1.12, power: 1.13, aggression: 0.55, fieldSpeed: 5.9, tricks: 0.15, overs: 2, prize: 55, intro: 'They only know one shot, and it goes a very long way.' },
  { id: 'lamp', name: 'Lamplighters', kit: { shirt: '#f0b429', trim: '#3a3a4a', cap: '#3a3a4a' }, pace: 18.2, batting: 1.4, power: 1.12, aggression: 0.35, fieldSpeed: 6.2, tricks: 0.22, overs: 3, prize: 70, intro: 'Patient, tidy, and they hardly ever drop a catch.' },
  { id: 'hotel', name: 'Grand Hotel', kit: { shirt: '#f4f1ea', trim: '#a8243b', cap: '#a8243b' }, pace: 19.5, batting: 1.5, power: 1.14, aggression: 0.42, fieldSpeed: 6.5, tricks: 0.24, overs: 3, prize: 120, intro: 'Holders of the Tide Cup for nine summers. They polish it daily.' },
];

const polar = ([degrees, r]: readonly [number, number]): Spot => ({ x: Math.sin((degrees * Math.PI) / 180) * r, z: -Math.cos((degrees * Math.PI) / 180) * r });
/** Eight fielders each, as [degrees from straight, metres from the middle]. */
export const FIELDS: readonly { name: string; spots: Spot[] }[] = [
  { name: 'Balanced', spots: ([[25, 29], [-28, 30], [70, 24], [-72, 23], [112, 33], [-118, 34], [48, 38], [-48, 39]] as const).map(polar) },
  { name: 'Spread', spots: ([[15, 37], [-18, 38], [60, 27], [-55, 26], [95, 37], [-95, 37], [140, 30], [-150, 29]] as const).map(polar) },
  { name: 'Straight', spots: ([[32, 24], [-30, 24], [82, 36], [-78, 38], [55, 37], [-125, 28], [150, 26], [0, 38]] as const).map(polar) },
  { name: 'Close in', spots: ([[20, 18], [-22, 18], [65, 19], [-60, 20], [105, 21], [-110, 22], [38, 39], [-40, 39]] as const).map(polar) },
];
/** The fields that computer captains use. */
export const FIELD_SETTINGS = FIELDS.slice(0, 3).map((f) => f.spots);
