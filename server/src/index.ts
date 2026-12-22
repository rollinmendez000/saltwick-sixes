import { Board } from './Board';
import type { Env } from './env';
import { Room } from './Room';
import { Vault } from './Vault';

export { Board, Room, Vault };

const CONSONANTS = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels, so codes never spell anything
const newRoomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => CONSONANTS[b % CONSONANTS.length]).join('');
const MAX_BODY = 12_000;

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  const text = await request.text();
  if (text.length > MAX_BODY) return null;
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch { return null; }
}
const isSaveCode = (code: unknown): code is string => typeof code === 'string' && /^[A-Z2-7]{16}$/.test(code);

async function route(request: Request, env: Env, path: string): Promise<Response> {
  const { method } = request;
  const problem = (status: number, reason: string) => Response.json({ reason }, { status });

  const socket = path.match(/^\/rooms\/([A-Z]{5})\/ws$/);
  if (socket && request.headers.get('Upgrade') === 'websocket') return env.ROOMS.get(env.ROOMS.idFromName(socket[1]!)).fetch(request);
  if (method !== 'POST' && method !== 'PUT') return problem(404, 'Nothing here');
  const body = await readJson(request);
  if (!body) return problem(400, 'Expected a small JSON object');

  if (path === '/rooms' && method === 'POST') {
    const overs = body.overs === 1 || body.overs === 3 ? body.overs : 2;
    for (let i = 0; i < 5; i++) {
      const code = newRoomCode();
      if (await env.ROOMS.get(env.ROOMS.idFromName(code)).open(overs)) return Response.json({ code });
    }
    return problem(503, 'No free rooms');
  }
  const day = path.match(/^\/daily\/(\d{4}-\d{2}-\d{2})(\/read)?$/);
  if (day && method === 'POST') {
    const board = env.BOARDS.get(env.BOARDS.idFromName(day[1]!));
    if (day[2]) return Response.json(await board.read(String(body.playerId ?? '')));
    const rows = await board.post(day[1]!, body);
    return rows ? Response.json(rows) : problem(400, 'That score is not possible today');
  }
  if (path === '/saves/read' && method === 'POST') {
    return isSaveCode(body.code) ? Response.json({ data: await env.VAULTS.get(env.VAULTS.idFromName(body.code)).read() }) : problem(400, 'Bad code');
  }
  if (path === '/saves' && method === 'PUT') {
    if (!isSaveCode(body.code) || !body.data || typeof body.data !== 'object') return problem(400, 'Bad save');
    await env.VAULTS.get(env.VAULTS.idFromName(body.code)).write(JSON.stringify(body.data));
    return Response.json({ ok: true });
  }
  return problem(404, 'Nothing here');
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') ?? '';
    if (!env.ALLOWED_ORIGINS.split(',').includes(origin)) return new Response('Not allowed', { status: 403 });
    const cors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, PUT', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    const response = await route(request, env, new URL(request.url).pathname);
    if (response.status === 101) return response;
    const shared = new Response(response.body, response);
    for (const [name, value] of Object.entries(cors)) shared.headers.set(name, value);
    return shared;
  },
} satisfies ExportedHandler<Env>;
