import { game, setGame } from '@/state/store';
import { createRoom, roomSocket } from './api';
import { PING, PONG, type ClientMessage, type PlanMessage, type PlayedMessage, type Seat, type ServerMessage } from './protocol';

const MAX_RETRIES = 7;
const PING_EVERY = 4000;
const GIVE_UP_AFTER = 10_000;

/** One room: keeps the connection alive and holds messages until the match is ready for them. */
export class OnlineMatch {
  seat: Seat = 0;
  start: { seed: number; first: Seat; overs: number } | null = null;
  private socket: WebSocket | null = null;
  private token = crypto.randomUUID();
  private plans = new Map<number, PlanMessage>();
  private results = new Map<number, PlayedMessage>();
  private lastSent: ClientMessage | null = null;
  private retries = 0;
  private closed = false;
  private heard = 0;
  private pinging: ReturnType<typeof setInterval> | undefined;

  constructor(private code: string, private onStart: () => void) {}

  static async create(overs: number, onStart: () => void) {
    const { code } = await createRoom(overs);
    return new OnlineMatch(code, onStart).connect();
  }
  connect() {
    const { names = [null, null], here = [false, false] } = game().online ?? {};
    setGame({ online: { code: this.code, status: this.start ? 'playing' : 'connecting', seat: this.seat, names, here, problem: null, rematch: [false, false] } });
    const socket = roomSocket(this.code);
    this.socket = socket;
    this.heard = Date.now();
    clearInterval(this.pinging);
    this.pinging = setInterval(() => {
      if (Date.now() - this.heard > GIVE_UP_AFTER) this.reconnect(socket);
      else if (socket.readyState === WebSocket.OPEN) socket.send(PING);
    }, PING_EVERY);
    socket.onopen = () => {
      this.retries = 0;
      this.transmit({ type: 'hello', name: game().save.nickname, token: this.token });
      if (this.lastSent) this.transmit(this.lastSent); // the server ignores anything it already has
    };
    socket.onmessage = (e) => {
      if (this.socket !== socket) return;
      this.heard = Date.now();
      if (e.data !== PONG) this.receive(JSON.parse(String(e.data)) as ServerMessage);
    };
    socket.onclose = () => this.reconnect(socket);
    return this;
  }
  private reconnect(from: WebSocket) {
    if (this.closed || this.socket !== from) return; // already being replaced
    this.socket = null;
    clearInterval(this.pinging);
    from.close();
    if (++this.retries > MAX_RETRIES) return this.patch({ status: 'lost', problem: 'The connection was lost.' });
    setTimeout(() => { if (!this.closed) this.connect(); }, 150 * 2 ** this.retries);
  }
  private patch(change: Partial<NonNullable<ReturnType<typeof game>['online']>>) {
    const { online } = game();
    if (online) setGame({ online: { ...online, ...change } });
  }
  private receive(m: ServerMessage) {
    switch (m.type) {
      case 'room':
        this.seat = m.seat;
        return this.patch({ seat: m.seat, names: m.names, here: m.here, status: this.start ? 'playing' : 'waiting' });
      case 'start':
        if (this.start?.seed === m.seed) return; // sent again after a reconnect
        this.start = m;
        this.plans.clear();
        this.results.clear();
        this.lastSent = null;
        this.patch({ status: 'playing', rematch: [false, false] });
        return this.onStart();
      case 'plan': return void this.plans.set(m.n, m);
      case 'played': return void this.results.set(m.n, m);
      case 'again': {
        const rematch = [...(game().online?.rematch ?? [false, false])];
        rematch[m.seat] = true;
        return this.patch({ rematch });
      }
      case 'error':
        this.leave();
        setGame({ online: { code: this.code, status: 'lost', seat: 0, names: [null, null], here: [false, false], problem: m.reason, rematch: [false, false] } });
    }
  }
  private transmit(m: ClientMessage) { if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(m)); }
  send(m: PlanMessage | PlayedMessage | { type: 'again' }) {
    this.lastSent = m;
    this.transmit(m);
  }
  plan(n: number) { return this.plans.get(n) ?? null; }
  result(n: number) { return this.results.get(n) ?? null; }
  leave() {
    this.closed = true;
    clearInterval(this.pinging);
    this.socket?.close();
    setGame({ online: null });
  }
}
