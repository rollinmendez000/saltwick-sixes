import { DurableObject } from 'cloudflare:workers';
import { challengeFor } from '@/content/daily';
import { isNickname } from '@/content/nicknames';
import type { BoardRow } from '@/net/protocol';
import type { Env } from './env';

interface Entry { id: string; name: string; ballsLeft: number; wickets: number; runs: number }
const KEEP = 200;
const SHOW = 50;
const DAY = 86_400_000;
const whole = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const rank = (a: Entry, b: Entry) => b.ballsLeft - a.ballsLeft || a.wickets - b.wickets || b.runs - a.runs;

/** One day's leaderboard. It is deleted a week later. */
export class Board extends DurableObject<Env> {
  private async entries() { return (await this.ctx.storage.get<Entry[]>('entries')) ?? []; }
  private rows(entries: Entry[], playerId: string): BoardRow[] {
    return entries.slice(0, SHOW).map(({ id, ...row }) => (id === playerId ? { ...row, you: true } : row)); // ids are never sent out
  }
  async read(playerId: string) { return this.rows(await this.entries(), playerId); }

  /** Checks that a score is possible. It cannot prove that somebody really played it. */
  async post(day: string, { playerId, name, runs, balls, wickets }: Record<string, unknown>) {
    const c = challengeFor(day);
    const now = Date.now();
    const noon = Date.parse(`${day}T12:00:00Z`);
    if (!Number.isFinite(noon) || Math.abs(now - noon) > 1.6 * DAY) return null; // somewhere on Earth it is that day
    if (typeof playerId !== 'string' || !/^[0-9a-f]{24}$/.test(playerId) || !isNickname(name)) return null;
    if (!whole(balls, 1, c.balls) || !whole(wickets, 0, c.wickets - 1) || !whole(runs, c.target, c.target + 5) || runs > (balls - wickets) * 6) return null;

    const all = await this.entries();
    const mine = all.find((e) => e.id === playerId);
    const entry: Entry = { id: playerId, name, ballsLeft: c.balls - balls, wickets, runs };
    const best = mine && rank(mine, entry) <= 0 ? { ...mine, name } : entry;
    const next = [...all.filter((e) => e !== mine), best].sort(rank).slice(0, KEEP);
    await this.ctx.storage.put('entries', next);
    await this.ctx.storage.setAlarm(noon + 7 * DAY);
    return this.rows(next, playerId);
  }
  override async alarm() { await this.ctx.storage.deleteAll(); }
}
