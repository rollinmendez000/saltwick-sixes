/** Messages between the game and the match server. Both sides import this file. */
import type { BallResult, MatchState } from '@/rules/match';
import type { BowlKind, Shot, Spot } from '@/rules/types';

export type Seat = 0 | 1;
/** Sent every few seconds, so that a connection that died quietly is noticed. */
export const PING = 'ping';
export const PONG = 'pong';
/** n counts every ball of the match, so repeats after a dropped connection can be ignored. */
export interface PlanMessage { type: 'plan'; n: number; kind: BowlKind; aimX: number; aimZ: number; accuracy: number; field: Spot[] }
export interface PlayedMessage { type: 'played'; n: number; shot: Shot | null; /** Times at which runs were called. */ calls: number[]; ball: BallResult }
export type ClientMessage = { type: 'hello'; name: string; token: string } | PlanMessage | PlayedMessage | { type: 'again' };
export type ServerMessage =
  | { type: 'room'; seat: Seat; names: (string | null)[]; here: boolean[]; overs: number }
  | { type: 'start'; seed: number; /** Bats first. */ first: Seat; overs: number }
  | PlanMessage
  | PlayedMessage
  | { type: 'again'; seat: Seat }
  | { type: 'error'; reason: string };

export const ballNumber = (s: MatchState) => s.rivals.log.length + s.player.log.length;
export const battingSeat = (s: MatchState, first: Seat): Seat => (s.innings === 'rivals' ? first : ((1 - first) as Seat));

export interface BoardRow { name: string; ballsLeft: number; wickets: number; runs: number; you?: boolean }
export interface BoardEntry { playerId: string; name: string; runs: number; balls: number; wickets: number }
