import { describe, expect, it } from 'vitest';
import { challengeFor, currentStreak, dayBefore, recordWin } from '@/content/daily';
import { DIFFICULTIES, type DifficultyId } from '@/content/difficulty';
import { FIELD_SETTINGS, RIVALS } from '@/content/rivals';
import {
  advanceRuns, applyBall, ballsLeft, bell, callRun, clamp, createChase, createDelivery, createMatch, pick, planPlayerDelivery, planRivalDelivery,
  planRivalShot, playShot, finishRuns, noRuns, resolvePlay, RUN_SECONDS, seeded, startChase, traceFlight, type MatchState, type Rng,
} from '.';
import { FIELDS } from '@/content/rivals';
import { afterBowling, isLegalField, judgeShot, noStats, type BowlKind } from '.';

const straight = { kind: 'quick', bounceX: 0, bounceZ: 5, speed: 17, swing: 0, turn: 0 } as const;

describe('delivery', () => {
  it('passes through the chosen bounce point', () => {
    const d = createDelivery({ ...straight, bounceX: 0.3 });
    expect(d.at(d.bounceTime).x).toBeCloseTo(0.3);
    expect(d.at(d.bounceTime).z).toBeCloseTo(5);
  });
  it('hits the stumps when full and straight, and climbs over when short', () => {
    expect(createDelivery({ ...straight, turn: 0.1 }).hitsStumps).toBe(true);
    expect(createDelivery({ ...straight, bounceZ: -1 }).hitsStumps).toBe(false);
  });
});

describe('batting', () => {
  const ball = { x: 0, y: 0.7, z: 7.4 };
  it('misses when the timing is far out', () => {
    expect(playShot(seeded(1), { early: 0.3, aim: 0, inTheAir: false }, ball, 1, 1)).toBeNull();
  });
  it('sends a perfect lofted straight drive over the rope', () => {
    const hit = playShot(seeded(1), { early: 0, aim: 0, inTheAir: true }, ball, 1, 1)!;
    expect(hit.timing).toBe('Perfect');
    expect(resolvePlay(seeded(2), traceFlight(ball, hit.velocity), [{ x: 0, z: 15 }], 6, 0.9)).toMatchObject({ kind: 'boundary', runs: 6 });
  });
  it('gives the same hit for the same seed', () => {
    const shot = { early: 0.12, aim: 0.4, inTheAir: true };
    expect(playShot(seeded(9), shot, ball, 1, 1)).toEqual(playShot(seeded(9), shot, ball, 1, 1));
  });
});

describe('scoring', () => {
  const runs = (n: number) => ({ kind: 'runs', runs: n }) as const;
  const bowlOut = (s: MatchState) => [1, 2, 3].reduce((m) => applyBall(m, { kind: 'out' }), s);
  it('counts a wide as a run but not a ball', () => {
    const s = applyBall(createMatch(2), { kind: 'wide' });
    expect([s.rivals.runs, ballsLeft(s)]).toEqual([1, 12]);
  });
  it('breaks after three wickets, then ends as soon as the target is reached', () => {
    let s = bowlOut(applyBall(createMatch(2), runs(4)));
    expect([s.status, s.target]).toEqual(['break', 5]);
    s = applyBall(startChase(s), runs(6));
    expect(s.status).toBe('won');
  });
  it('ties when the scores are level', () => {
    const chase = startChase(bowlOut(applyBall(createMatch(2), runs(4))));
    expect(bowlOut(applyBall(chase, runs(4))).status).toBe('tied');
  });
  it('fails net practice after six balls', () => {
    let s = createChase(12, 6);
    for (let i = 0; i < 6; i++) s = applyBall(s, runs(1));
    expect(s.status).toBe('lost');
  });
});

/** Plays whole matches with a stand-in player whose timing is off by `error` seconds on average. */
function winRate(rng: Rng, index: number, power: number, room: number, error: number, { games = 300, level = 'normal' as DifficultyId, start = null as (() => MatchState) | null } = {}) {
  const rules = DIFFICULTIES[level];
  const base = RIVALS[index]!;
  const team = { ...base, pace: base.pace * rules.pace, batting: base.batting * rules.rivalBatting };
  let wins = 0;
  for (let g = 0; g < games; g++) {
    let s = start ? start() : createMatch(team.overs);
    while (s.status === 'playing' || s.status === 'break') {
      if (s.status === 'break') s = startChase(s);
      const mine = s.innings === 'player';
      const field = [...pick(rng, FIELD_SETTINGS), { x: 0.75, z: -8 }, { x: 0.5, z: 15.5 }];
      const accuracy = clamp(0.7 + bell(rng) * 0.2, 0, 1);
      const plan = mine ? planRivalDelivery(rng, team) : planPlayerDelivery(rng, pick(rng, ['quick', 'cutter', 'looper', 'yorker', 'bouncer'] as const), 0.1, 4.2, accuracy);
      const shot = mine
        ? { early: bell(rng) * error, aim: bell(rng) * 0.8, inTheAir: rng() < 0.35, power }
        : planRivalShot(rng, plan, accuracy, 0, team, ballsLeft(s), field.slice(0, 8));
      const d = createDelivery(plan);
      if (d.isWide && !mine) { s = applyBall(s, { kind: 'wide' }); continue; }
      const at = d.at(d.hitTime);
      const hit = playShot(rng, shot, at, shot.power, mine ? room * rules.room : 1);
      if (!hit) { s = applyBall(s, d.hitsStumps ? { kind: 'out' } : runsOf(0)); continue; }
      const play = resolvePlay(rng, traceFlight(at, hit.velocity), field, mine ? team.fieldSpeed : 6, mine ? 0.8 + team.batting * 0.08 : 0.9);
      s = applyBall(s, play.kind === 'caught' ? { kind: 'out' } : runsOf(play.runs));
    }
    if (s.status === 'won') wins++;
  }
  return wins / games;
}
const runsOf = (runs: number) => ({ kind: 'runs', runs }) as const;

/** Average runs and share of wickets for one kind of shot, aimed anywhere in front of the batter. */
function shotValue(inTheAir: boolean, error: number, balls = 4000) {
  const rng = seeded(7);
  const ball = { x: 0.1, y: 0.7, z: 7.4 };
  let runs = 0;
  let wickets = 0;
  for (let i = 0; i < balls; i++) {
    const hit = playShot(rng, { early: bell(rng) * error, aim: bell(rng) * 0.9, inTheAir }, ball, 1, 1);
    if (!hit) continue;
    const play = resolvePlay(rng, traceFlight(ball, hit.velocity), [...pick(rng, FIELD_SETTINGS), { x: 0.75, z: -8 }, { x: 0.5, z: 15.5 }], RIVALS[1]!.fieldSpeed, 0.88);
    runs += play.runs;
    if (play.kind === 'caught') wickets++;
  }
  return { runs: runs / balls, wickets: wickets / balls };
}

describe('balance', () => {
  it('makes ground shots safe and useful, and lofted shots richer but riskier', () => {
    const ground = shotValue(false, 0.05);
    const air = shotValue(true, 0.05);
    console.info('ground', ground, 'air', air);
    expect(ground.runs).toBeGreaterThan(1);
    expect(air.runs).toBeGreaterThan(ground.runs * 1.3);
    expect(air.wickets).toBeGreaterThan(ground.wickets * 3);
  });
  it('lets a careful player win most matches, and a careless one lose many', () => {
    RIVALS.forEach((_, i) => {
      const careful = winRate(seeded(i + 1), i, 1 + Math.min(i, 2) * 0.07, i > 1 ? 1.22 : 1, 0.055);
      const careless = winRate(seeded(i + 1), i, 1, 1, 0.14);
      console.info(`${RIVALS[i]!.name}: careful ${careful.toFixed(2)}, careless ${careless.toFixed(2)}`);
      expect(careful).toBeGreaterThan(0.6);
      expect(careless).toBeLessThan(careful - 0.15);
    });
  });
  it('makes easy clearly easier and hard clearly harder', () => {
    for (const i of [1, 4]) {
      const [easy, normal, hard] = (['easy', 'normal', 'hard'] as const).map((level) => winRate(seeded(3), i, 1.07, 1, 0.09, { level }));
      console.info(`${RIVALS[i]!.name}: easy ${easy!.toFixed(2)}, normal ${normal!.toFixed(2)}, hard ${hard!.toFixed(2)}`);
      expect(easy).toBeGreaterThan(normal! + 0.05);
      expect(hard).toBeLessThan(normal! - 0.05);
    }
  });
});

describe('new deliveries, shots and fields', () => {
  const at = (kind: BowlKind) => { const d = createDelivery(planPlayerDelivery(seeded(4), kind, 0, 4.2, 1)); return { d, y: d.at(d.hitTime).y }; };
  it('keeps yorkers low and bouncers high', () => {
    expect(at('yorker').y).toBeLessThan(0.36);
    expect(at('yorker').d.hitsStumps).toBe(true);
    expect(at('bouncer').y).toBeGreaterThan(1.15);
    expect(at('bouncer').d.hitsStumps).toBe(false);
  });
  it('rewards the right shot for the ball', () => {
    const high = { x: 0, y: 1.5, z: 7.4 };
    expect(judgeShot({ aim: -1.5, inTheAir: false }, high)).toEqual({ name: 'pull', fit: 1 });
    expect(judgeShot({ aim: 0, inTheAir: false }, high).fit).toBeLessThan(1);
    expect(judgeShot({ aim: 1.4, inTheAir: false }, { ...high, y: 0.2 }).fit).toBeLessThan(1);
  });
  it('makes every delivery worth bowling', () => {
    const rng = seeded(8);
    const cost = (kind: BowlKind) => {
      let runs = 0, outs = 0;
      for (let i = 0; i < 3000; i++) {
        const field = [...FIELDS[0]!.spots, { x: 0.75, z: -8 }, { x: 0.5, z: 15.5 }];
        const accuracy = clamp(0.7 + bell(rng) * 0.2, 0, 1);
        const plan = planPlayerDelivery(rng, kind, 0.1, 4.2, accuracy);
        const shot = planRivalShot(rng, plan, accuracy, i % 2, RIVALS[2]!, 9, FIELDS[0]!.spots);
        const d = createDelivery(plan);
        const ball = d.at(d.hitTime);
        const hit = playShot(rng, shot, ball, shot.power, 1);
        if (!hit) { if (d.hitsStumps) outs++; continue; }
        const play = resolvePlay(rng, traceFlight(ball, hit.velocity), field, 6, 0.9);
        if (play.kind === 'caught') outs++;
        runs += play.runs;
      }
      return { runs: runs / 3000, outs: outs / 3000 };
    };
    for (const kind of ['quick', 'cutter', 'looper', 'yorker', 'bouncer'] as const) {
      const c = cost(kind);
      console.info(`${kind}: ${c.runs.toFixed(2)} runs, ${c.outs.toFixed(2)} wickets a ball`);
      expect(c.runs).toBeLessThan(2.6);
      expect(c.outs).toBeGreaterThan(0.07);
    }
  });
  it('has only legal preset fields', () => FIELDS.forEach((f) => expect(isLegalField(f.spots)).toBe(true)));
  it('spots a hat-trick, even with a wide in between', () => {
    expect(afterBowling(noStats(), ['W', 'W', 'wd', 'W']).hatTricks).toBe(1);
    expect(afterBowling(noStats(), ['W', '1', 'W']).hatTricks).toBe(0);
  });
});

describe('calling runs', () => {
  it('scores a run once the batters are across', () => {
    expect(finishRuns(callRun(noRuns(), 0.5), 0.5 + RUN_SECONDS)).toEqual({ runs: 1, runOut: false });
  });
  it('runs the batters out when the ball beats them, keeping finished runs', () => {
    const second = callRun(callRun(noRuns(), 0.2), 0.8);
    expect(finishRuns(second, 0.2 + RUN_SECONDS * 1.5)).toEqual({ runs: 1, runOut: true });
  });
  it('lets a diving batter in, and lets you change your mind about another', () => {
    expect(finishRuns(callRun(noRuns(), 0), RUN_SECONDS * 0.95)).toEqual({ runs: 1, runOut: false });
    const stay = callRun(callRun(callRun(noRuns(), 0), 0.4), 0.9);
    expect(advanceRuns(stay, 9)).toEqual({ completed: 1, startedAt: null, again: false });
  });
  it('counts finished runs when the last pair is run out, even if they win the match', () => {
    expect(applyBall(createChase(2, 6, 1), { kind: 'out', runs: 2 }).status).toBe('won');
  });
});

describe('daily challenge', () => {
  const days = Array.from({ length: 60 }, (_, i) => { const d = new Date(2027, 0, 1 + i); return `2027-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  it('is the same all day and changes between days', () => {
    expect(challengeFor(days[0]!)).toEqual(challengeFor(days[0]!));
    expect(new Set(days.map((d) => JSON.stringify({ ...challengeFor(d), key: '', seed: 0 }))).size).toBeGreaterThan(15);
  });
  it('is always winnable but never a gift', () => {
    const rates = days.map((d) => { const c = challengeFor(d); return winRate(seeded(5), c.rival, 1, 1, 0.055, { games: 120, start: () => createChase(c.target, c.balls, c.wickets) }); });
    console.info(`daily: ${Math.min(...rates).toFixed(2)} to ${Math.max(...rates).toFixed(2)}, average ${(rates.reduce((a, b) => a + b) / rates.length).toFixed(2)}`);
    expect(Math.min(...rates)).toBeGreaterThan(0.3);
    expect(Math.max(...rates)).toBeLessThan(0.93);
  });
  it('builds a streak on consecutive days and drops it after a miss', () => {
    expect(dayBefore('2027-03-01')).toBe('2027-02-28');
    const two = recordWin(recordWin({ lastWon: null, streak: 0 }, '2026-12-31'), '2027-01-01');
    expect(two.streak).toBe(2);
    expect(recordWin(two, '2027-01-01').streak).toBe(2);
    expect(currentStreak(two, '2027-01-03')).toBe(0);
  });
});
