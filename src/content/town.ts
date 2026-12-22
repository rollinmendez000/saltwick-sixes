import type { Spot } from '@/rules/types';
import type { PersonLook } from '@/world/Person';

export type TownsfolkId = 'nell' | 'mabel' | 'ivy' | 'tam' | 'gus';
export interface Townsperson extends Spot { id: TownsfolkId; name: string; look: PersonLook }

export const TOWNSFOLK: readonly Townsperson[] = [
  { id: 'nell', name: 'Nell, club captain', x: 2.6, z: -48.6, look: { shirt: '#ffffff', trim: '#ff6246', longHair: true, hair: '#a34a2a', hat: 'cap', cap: '#ff6246' } },
  { id: 'mabel', name: 'Mabel, baker', x: -46, z: -62.6, look: { shirt: '#a9d9e8', apron: '#ffffff', legs: '#5b6d8a', longHair: true, hair: '#c9c2b8' } },
  { id: 'ivy', name: 'Ivy, bat maker', x: 32, z: -62.6, look: { shirt: '#2f7d5b', apron: '#c99a6b', legs: '#3a4a55', longHair: true, hair: '#22222a' } },
  { id: 'tam', name: 'Tam, fisherman', x: 22.4, z: 57, look: { shirt: '#ffd84d', trim: '#0a4a59', legs: '#0a4a59', hair: '#c9c2b8' } },
  { id: 'gus', name: 'Gus, lighthouse kid', x: 10, z: 51, look: { shirt: '#d977a0', legs: '#3d7f8c', hair: '#c98a3d', scale: 0.9 } },
];

export const TIPS = [
  'Swing when the white ring shrinks to meet the yellow one.',
  'A ball on your right likes to go right. Don’t fight it.',
  'Hit it in the air only if you can see a gap out there.',
  'When you bowl, mix up your deliveries. Batters notice repeats.',
  'The gulls here have no manners at all.',
  'You can see the whole ground from the lighthouse.',
  'Aim your bowling just short of the batter’s toes.',
] as const;

/** Routes the wandering locals walk, there and back. */
export const STROLLS: readonly [Spot, Spot][] = [
  [{ x: -60, z: -59 }, { x: 60, z: -59 }],
  [{ x: 56, z: -86 }, { x: -56, z: -86 }],
  [{ x: -55, z: 51.5 }, { x: 55, z: 51.5 }],
  [{ x: -63.5, z: -50 }, { x: -63.5, z: 46 }],
  [{ x: 63.5, z: 44 }, { x: 63.5, z: -50 }],
  [{ x: -14, z: -68 }, { x: 14, z: -68 }],
];

export const LOST_BALLS: readonly Spot[] = [
  { x: -14, z: -85 }, { x: 62, z: -106 }, { x: -66, z: -94 }, { x: 24, z: 102 }, { x: -61, z: 63 }, { x: -58, z: 16 }, { x: 57, z: 47 }, { x: 40, z: -76 },
];
export const LOST_BALL_COINS = 6;
export const ALL_BALLS_COINS = 50;
