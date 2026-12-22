import { DurableObject } from 'cloudflare:workers';
import { isNickname } from '@/content/nicknames';
import { ballNumber, battingSeat, PING, PONG, type ClientMessage, type PlanMessage, type PlayedMessage, type Seat, type ServerMessage } from '@/net/protocol';
import { isLegalField } from '@/rules/fielding';
import { applyBall, createDuel, startChase, type BallResult, type MatchState } from '@/rules/match';
import type { Env } from './env';

interface Saved {
  overs: number;
  names: [string | null, string | null];
  tokens: [string | null, string | null];
  match: { seed: number; first: Seat; state: MatchState } | null;
  /** The last of each message, sent again to anyone who reconnects. */
  plan: PlanMessage | null;
  played: PlayedMessage | null;
  again: [boolean, boolean];
}
const KINDS = ['quick', 'cutter', 'looper', 'yorker', 'bouncer'];
const IDLE = 60 * 60 * 1000;
const inRange = (v: unknown, lo: number, hi: number) => typeof v === 'number' && v >= lo && v <= hi;

function isBall(b: unknown): b is BallResult {
  const { kind, runs } = (b ?? {}) as { kind?: unknown; runs?: unknown };
  const fine = Number.isInteger(runs) && inRange(runs, 0, 6);
  return kind === 'wide' || (kind === 'runs' && fine) || (kind === 'out' && (runs === undefined || fine));
}
function isPlan(m: PlanMessage) {
  return KINDS.includes(m.kind) && inRange(m.aimX, -0.7, 0.8) && inRange(m.aimZ, -1, 6.3) && inRange(m.accuracy, 0, 1)
    && Array.isArray(m.field) && m.field.every((s) => inRange(s?.x, -42, 42) && inRange(s?.z, -42, 42)) && isLegalField(m.field);
}
function isPlayed(m: PlayedMessage) {
  const s = m.shot;
  return isBall(m.ball) && Array.isArray(m.calls) && m.calls.length < 40 && m.calls.every((c) => inRange(c, 0, 20))
    && (s === null || (inRange(s?.early, -1, 2) && inRange(s?.aim, -4, 4) && typeof s?.inTheAir === 'boolean'));
}

/** Two seats and a match. It keeps the score with the same rules as the game, and passes each ball across. */
export class Room extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG)); // answered without waking the room
  }
  private async load() { return this.ctx.storage.get<Saved>('room'); }
  private async save(room: Saved) {
    await this.ctx.storage.put('room', room);
    await this.ctx.storage.setAlarm(Date.now() + IDLE);
  }
  /** False when the code is already taken. */
  async open(overs: number) {
    if (await this.load()) return false;
    await this.save({ overs, names: [null, null], tokens: [null, null], match: null, plan: null, played: null, again: [false, false] });
    return true;
  }

  override async fetch() {
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server); // hibernates, so a quiet room costs nothing
    return new Response(null, { status: 101, webSocket: client });
  }
  private seatOf(ws: WebSocket) { return (ws.deserializeAttachment() as { seat: Seat } | null)?.seat ?? null; }
  private send(ws: WebSocket, m: ServerMessage) { try { ws.send(JSON.stringify(m)); } catch { /* it has just closed */ } }
  private sendTo(seat: Seat, m: ServerMessage) { for (const ws of this.ctx.getWebSockets()) if (this.seatOf(ws) === seat) this.send(ws, m); }
  private announce(room: Saved, leaving?: WebSocket) {
    const open = this.ctx.getWebSockets().filter((ws) => ws !== leaving);
    const here = [0, 1].map((s) => open.some((ws) => this.seatOf(ws) === s));
    for (const ws of open) {
      const seat = this.seatOf(ws);
      if (seat !== null) this.send(ws, { type: 'room', seat, names: room.names, here, overs: room.overs });
    }
    return here;
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string' || raw.length > 6000) return;
    let m: ClientMessage;
    try { m = JSON.parse(raw) as ClientMessage; } catch { return; }
    const room = await this.load();
    if (!room) {
      this.send(ws, { type: 'error', reason: 'There is no room with that code.' });
      return ws.close(4004);
    }
    const seat = this.seatOf(ws);
    if (seat === null) return m.type === 'hello' ? this.welcome(ws, room, m) : undefined;

    if (m.type === 'again') {
      if (room.match?.state.status === 'playing' || room.again[seat]) return;
      room.again[seat] = true;
      if (room.again[0] && room.again[1]) return this.begin(room, (1 - (room.match?.first ?? 1)) as Seat);
      await this.save(room);
      for (const s of [0, 1] as const) this.sendTo(s, { type: 'again', seat });
      return;
    }
    const { match } = room;
    if (!match || match.state.status !== 'playing' || (m.type !== 'plan' && m.type !== 'played') || m.n !== ballNumber(match.state)) return;
    const batter = battingSeat(match.state, match.first);
    if (m.type === 'plan') {
      if (seat === batter || room.plan?.n === m.n || !isPlan(m)) return;
      room.plan = m;
    } else {
      if (seat !== batter || room.plan?.n !== m.n || !isPlayed(m)) return;
      room.played = m;
      match.state = startChase(applyBall(match.state, m.ball));
    }
    await this.save(room);
    this.sendTo((1 - seat) as Seat, m);
  }

  private async welcome(ws: WebSocket, room: Saved, { name, token }: { name: string; token: string }) {
    if (typeof token !== 'string' || token.length < 20 || token.length > 60 || !isNickname(name)) return ws.close(4000);
    let seat = room.tokens.indexOf(token);
    if (seat < 0) seat = room.tokens.indexOf(null);
    if (seat < 0) {
      this.send(ws, { type: 'error', reason: 'That room already has two players.' });
      return ws.close(4003);
    }
    for (const old of this.ctx.getWebSockets()) if (old !== ws && this.seatOf(old) === seat) old.close(4001);
    ws.serializeAttachment({ seat });
    room.tokens[seat] = token;
    room.names[seat] = name;
    await this.save(room);
    this.announce(room);
    if (room.match) {
      const { seed, first } = room.match;
      this.send(ws, { type: 'start', seed, first, overs: room.overs });
      if (room.plan) this.send(ws, room.plan);
      if (room.played) this.send(ws, room.played);
    } else if (room.tokens[0] && room.tokens[1]) await this.begin(room, 0);
  }
  private async begin(room: Saved, first: Seat) {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0]! >>> 1;
    Object.assign(room, { match: { seed, first, state: createDuel(room.overs) }, plan: null, played: null, again: [false, false] });
    await this.save(room);
    for (const s of [0, 1] as const) this.sendTo(s, { type: 'start', seed, first, overs: room.overs });
  }
  override async webSocketClose(ws: WebSocket) {
    try { ws.close(1000); } catch { /* already closed */ } // without this answer, browsers wait 10 seconds before reconnecting
    const room = await this.load();
    if (room && this.seatOf(ws) !== null) this.announce(room, ws);
  }
  override async alarm() {
    for (const ws of this.ctx.getWebSockets()) ws.close(4008, 'Idle');
    await this.ctx.storage.deleteAll();
  }
}
