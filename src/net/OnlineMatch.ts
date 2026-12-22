import { game, setGame } from '@/state/store';
import { createRoom, roomSocket } from './api';
import type { ClientMessage, PlanMessage, PlayedMessage, Seat, ServerMessage } from './protocol';

const MAX_RETRIES = 6;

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
    socket.onopen = () => {
      this.retries = 0;
      this.transmit({ type: 'hello', name: game().save.nickname, token: this.token });
      if (this.lastSent) this.transmit(this.lastSent); // the server ignores anything it already has
    };
    socket.onmessage = (e) => this.receive(JSON.parse(String(e.data)) as ServerMessage);
    socket.onclose = () => {
      if (this.closed || this.socket !== socket) return;
      if (++this.retries > MAX_RETRIES) return this.patch({ status: 'lost', problem: 'The connection was lost.' });
      this.patch({ here: this.seat === 0 ? [false, game().online?.here[1] ?? false] : [game().online?.here[0] ?? false, false] });
      setTimeout(() => { if (!this.closed) this.connect(); }, 500 * 2 ** this.retries);
    };
    return this;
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
    this.socket?.close();
    setGame({ online: null });
  }
}
