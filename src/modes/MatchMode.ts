import { FIELD_SETTINGS, FIELDS } from '@/content/rivals';
import { BATS, GLOVES } from '@/content/shop';
import type { Engine } from '@/engine/Engine';
import { clamp, lerp } from '@/engine/math';
import { ballNumber, battingSeat, type PlayedMessage } from '@/net/protocol';
import {
  advanceRuns, afterBatting, afterBowling, afterMatch, applyBall, ballsLeft, callRun, createDelivery, finishRuns, FIXED_LENGTH, noRuns, pick, planPlayerDelivery,
  planRivalDelivery, planRivalShot, playShot, resolvePlay, runProgress, runsNeeded, seeded, startChase, STEPS_PER_SECOND, traceFlight,
  type BallResult, type BowlKind, type BowlPlan, type Delivery, type Flight, type Hit, type PlayResult, type Rng, type Shot, type Spot,
} from '@/rules';
import { callout, game, isPaused, say, setGame, updateSave, type MatchHud } from '@/state/store';
import { MatchCamera } from './match/MatchCamera';
import { plural, showResult } from './match/results';
import { createSetup, PRACTICE_TARGET, type MatchChoice, type MatchSetup } from './match/setup';
import { BOWLER, Stage } from './match/Stage';
import { describeRuns, headline } from './match/words';
import type { Mode } from './Mode';

const RUN_UP = 1.45;
const AFTER_BALL = 1.55;
const REPLAY_SPEED = 0.6;
const REPLAY_LIMIT = 4.5;
const meterAt = (time: number) => 0.5 - 0.5 * Math.cos(time * 4.6);
/** Works out how the batters are doing from the times at which runs were called. */
const runningAt = (calls: readonly number[], time: number) => advanceRuns(calls.filter((c) => c <= time).reduce((r, c) => callRun(advanceRuns(r, c), c), noRuns()), time);

interface FlightPhase {
  name: 'flight'; plan: BowlPlan; delivery: Delivery; bounced: boolean; tried: boolean;
  /** The shot of a batter who is not on this device, if they played one. */
  answer: (Shot & { power: number }) | null;
}
interface PlayPhase { name: 'play'; flight: Flight; result: PlayResult; hit: Hit; from: Spot[]; direction: Spot; /** Null when the batters run by themselves. */ calls: number[] | null; thrown: boolean }
type Phase = { name: 'ready' } | { name: 'runUp' } | { name: 'sent'; plan: BowlPlan } | FlightPhase | PlayPhase | { name: 'after' } | { name: 'replay'; bowled: boolean } | { name: 'waiting' };

/** Turns the pure rules into a match you can watch and play. */
export class MatchMode implements Mode {
  private stage: Stage;
  private camera: MatchCamera;
  private setup: MatchSetup = createSetup('practice', game().save, null, []);
  private state = this.setup.state;
  private rng: Rng = Math.random;
  private phase: Phase = { name: 'waiting' };
  private clock = 0;
  private following: Spot | null = null;
  private hudKey = '';
  /** Kept for the replay. */
  private last: { delivery: Delivery | null; play: PlayPhase | null; worthIt: boolean } = { delivery: null, play: null, worthIt: false };
  // batting
  private swing: { shot: Shot; since: number } | null = null;
  private inTheAir = false;
  private ballsFaced = 0;
  // bowling
  private bowlKind: BowlKind = 'quick';
  private aim = { x: 0.1, z: 4.2 };
  private accuracy: number | null = null;
  private lastBall = { key: '', repeats: 0 };
  private drag: { id: number; x: number; y: number; aimX: number; aimZ: number } | null = null;

  constructor(private engine: Engine) {
    this.stage = new Stage(engine.scene);
    this.camera = new MatchCamera(engine);
  }

  prepare(choice: MatchChoice) {
    this.setup = createSetup(choice, game().save, this.engine.online, game().online?.names ?? []);
    this.state = this.setup.state;
    this.rng = seeded(Date.now());
    this.ballsFaced = 0;
    this.lastBall = { key: '', repeats: 0 };
  }
  enter() {
    setGame({ screen: 'match' });
    this.startInnings();
  }
  exit() {
    this.phase = { name: 'waiting' };
    this.following = null;
    this.stage.dismiss();
    setGame({ match: null, callout: null, fieldOpen: false });
  }
  focus() { return this.following ? this.stage.ball.position : { x: 0, z: 0 }; }

  /** Whether the person holding this device is batting. */
  private get batting() {
    const { online, state: { format } } = this.setup;
    if (online) return battingSeat(this.state, online.start!.first) === online.seat;
    return format === 'duel' || this.state.innings === 'player';
  }
  private get innings() { return this.state[this.state.innings]; }
  private get batters() { return this.setup.sides[this.state.innings]; }
  private get bowlers() {
    const { sides, rival, state: { format }, online } = this.setup;
    if (format === 'duel' && !online) return { name: rival.name, kit: rival.kit };
    return this.state.innings === 'rivals' ? sides.player : { name: sides.rivals.name, kit: sides.rivals.kit };
  }
  private go(phase: Phase, clock = 0) { this.phase = phase; this.clock = clock; }

  /** Seeded matches bowl the same ball number the same way every time. */
  private ballRng(use: number): Rng {
    const { seed, online } = this.setup;
    if (seed === null) return this.rng;
    return seeded(seed + (online ? ballNumber(this.state) : this.innings.log.length) * 101 + use);
  }

  private startInnings() {
    const { choice, daily } = this.setup;
    this.stage.cast(this.bowlers.kit, this.batters.kit, this.batType.colour);
    this.inTheAir = false;
    this.nextBall(2.2);
    if (choice === 'practice') callout('Net practice', `${PRACTICE_TARGET} runs from six balls`, 2.4);
    else if (daily) callout('Daily challenge', `${daily.target} runs from ${daily.balls} balls`, 2.6);
    else if (this.state.format === 'duel' && !this.setup.online) callout(this.batters.name, this.state.target ? `${this.state.target} to win` : 'Bat first and set a target', 2.6);
    else if (this.batting) callout('Your turn to bat', this.state.target ? `${this.state.target} to win` : 'Set them a target', 2.6);
    else callout('You bowl', this.state.target ? `Defend ${this.state.target - 1}` : `Keep ${this.setup.online ? this.batters.name : `the ${this.batters.name}`} quiet`, 2.6);
  }
  private get batType() {
    if (this.state.innings === 'rivals' && this.state.format === 'cup') return { colour: '#efd9a6', power: 1 };
    return BATS[this.setup.standardKit ? 0 : game().save.bat]!;
  }
  private nextBall(pause = 0.7) {
    this.go({ name: 'ready' }, -pause);
    this.swing = this.following = this.accuracy = null;
    this.last = { delivery: null, play: null, worthIt: false };
    if (this.humanBowls) this.stage.setField(game().save.field ?? FIELDS[0]!.spots);
    else if (!this.setup.online && this.innings.balls % 6 === 0) this.stage.setField(pick(this.ballRng(1), FIELD_SETTINGS));
    this.stage.takeGuard(this.batting);
    this.updateHud();
  }
  private get humanBowls() { return !this.batting; }

  // ---------- controls ----------
  setInTheAir(value: boolean) { this.inTheAir = value; this.updateHud(); }
  setBowlKind(kind: BowlKind) { if (this.phase.name === 'ready') { this.bowlKind = kind; this.aimAt(this.aim.x, this.aim.z); this.updateHud(); } }
  openField() { if (this.phase.name === 'ready' && this.humanBowls) setGame({ fieldOpen: true }); }
  setField(field: Spot[]) {
    updateSave({ field });
    if (this.humanBowls && this.phase.name === 'ready') this.stage.setField(field);
  }
  pressRun() {
    if (this.phase.name !== 'play' || !this.phase.calls || !this.batting || isPaused()) return;
    this.phase.calls.push(this.clock);
    this.engine.audio.tap();
    this.updateHud();
  }
  /** First press starts the run-up, second press stops the meter. */
  pressBowl() {
    if (this.batting || isPaused()) return;
    if (this.phase.name === 'ready' && this.clock > -1.4) this.go({ name: 'runUp' });
    else if (this.phase.name === 'runUp' && this.accuracy === null) {
      this.accuracy = 1 - Math.abs(meterAt(this.clock) - 0.5) * 2;
      this.engine.audio.tap();
    }
    this.updateHud();
  }
  private hitNow(aim: number) {
    if (!this.batting || this.phase.name !== 'flight' || this.swing) return;
    this.swing = { shot: { early: this.phase.delivery.hitTime - this.clock, aim, inTheAir: this.inTheAir }, since: 0 };
  }
  askToLeave() {
    if (isPaused()) return;
    const { choice } = this.setup;
    const warning = choice === 'practice' ? 'Nell will be waiting when you’re ready.' : choice === 'daily' ? 'You can try today’s challenge as often as you like.' : choice === 'online' ? 'This ends the match for both of you.' : 'This match won’t count, and you can start it again.';
    say('Leave the match?', warning, [{ label: 'Leave', onPick: () => this.engine.returnToTown() }, { label: 'Keep playing', quiet: true }]);
  }
  pointerDown(e: PointerEvent) {
    if (isPaused()) return;
    if (this.phase.name === 'replay') return this.nextStep();
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, aimX: this.aim.x, aimZ: this.aim.z };
  }
  pointerMove(e: PointerEvent) {
    const d = this.drag;
    if (d?.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!this.batting) {
      if (this.phase.name === 'ready') this.aimAt(d.aimX - dx * 0.006, d.aimZ - dy * 0.03);
    } else if (this.phase.name !== 'flight') {
      Object.assign(d, { x: e.clientX, y: e.clientY }); // a swipe counts from the moment the ball leaves the hand
    } else if (Math.hypot(dx, dy) > 22) {
      this.hitNow(Math.atan2(dx, -dy));
      this.drag = null;
    }
  }
  pointerUp(e: PointerEvent) { if (this.drag?.id === e.pointerId) this.drag = null; }
  keyDown(code: string) {
    if (isPaused()) return;
    if (code === 'KeyL' && this.batting) this.setInTheAir(!this.inTheAir);
    if (code === 'KeyF') this.openField();
    if (code !== 'Space') return;
    if (this.phase.name === 'replay') return this.nextStep();
    if (!this.batting) return this.pressBowl();
    if (this.phase.name === 'play') return this.pressRun();
    const { x, y } = this.engine.input.direction();
    this.hitNow(x || y ? Math.atan2(x, y) : 0);
  }
  private aimAt(x: number, z: number) { this.aim = { x: clamp(x, -0.7, 0.8), z: clamp(z, -1, 6.3) }; }

  // ---------- the loop ----------
  update(dt: number) {
    if (this.phase.name === 'waiting') this.stage.idle(dt);
    else if (!isPaused() || this.setup.online) this.advance(dt); // an online match cannot be paused
  }
  private advance(dt: number) {
    this.clock += dt;
    const { name } = this.phase;
    if (name !== 'play' && name !== 'replay') this.stage.idle(dt, name === 'runUp' ? this.stage.fielders[BOWLER] : undefined);
    let cut = false;
    switch (this.phase.name) {
      case 'ready': cut = this.stepReady(dt); break;
      case 'runUp': this.stepRunUp(dt); break;
      case 'sent': this.stepSent(this.phase.plan); break;
      case 'flight': cut = this.stepFlight(this.phase, dt); break;
      case 'play': this.stepPlay(this.phase, dt); break;
      case 'after': if (this.clock > AFTER_BALL) return this.afterBall(); break;
      case 'replay': return this.stepReplay(this.phase.bowled, dt);
    }
    if (this.swing) this.stage.swingBat((this.swing.since += dt));
    if (this.phase.name !== 'play' || this.clock < 0.5) this.stage.holdBat();
    this.stage.update(dt);
    if (this.following) this.camera.followBall(this.stage.ball.position, this.following);
    else if (this.batting) this.camera.behindBatter();
    else this.camera.behindBowler();
    this.camera.update(dt, cut);
  }

  private stepReady(dt: number) {
    if (this.batting) {
      const { online } = this.setup;
      const incoming = online?.plan(ballNumber(this.state));
      if (incoming && this.stage.field !== incoming.field) { this.stage.setField(incoming.field); this.updateHud(); }
      if (this.clock > 0.35 && (!online || incoming)) this.go({ name: 'runUp' });
    } else {
      const { x, y } = this.engine.input.direction();
      if (x || y) this.aimAt(this.aim.x - x * dt, this.aim.z + y * dt * 4.8);
      this.stage.bounceSpot.visible = true;
      this.stage.bounceSpot.position.set(this.aim.x, 0.04, FIXED_LENGTH[this.bowlKind] ?? this.aim.z);
    }
    return true;
  }
  private stepRunUp(dt: number) {
    this.stage.runUp(Math.min(1, this.clock / RUN_UP), dt);
    if (this.clock > RUN_UP * 0.65) this.stage.backlift(dt);
    if (!this.batting && this.accuracy === null) document.documentElement.style.setProperty('--meter', `${meterAt(this.clock) * 100}%`);
    if (this.clock >= RUN_UP) this.bowl();
  }
  private bowl() {
    const { online, rival } = this.setup;
    const n = ballNumber(this.state);
    if (this.batting) {
      const sent = online?.plan(n);
      return this.startFlight(sent ? planPlayerDelivery(this.ballRng(2), sent.kind, sent.aimX, sent.aimZ, sent.accuracy) : planRivalDelivery(this.ballRng(2), rival), null);
    }
    const accuracy = this.accuracy ?? 0.25;
    const plan = planPlayerDelivery(this.ballRng(2), this.bowlKind, this.aim.x, this.aim.z, accuracy);
    if (online) {
      online.send({ type: 'plan', n, kind: this.bowlKind, aimX: this.aim.x, aimZ: this.aim.z, accuracy, field: [...this.stage.field] });
      this.go({ name: 'sent', plan });
      return this.updateHud();
    }
    const key = `${this.bowlKind}${Math.floor(this.aim.z / 2)}`;
    this.lastBall = { key, repeats: key === this.lastBall.key ? this.lastBall.repeats + 1 : 0 };
    this.startFlight(plan, planRivalShot(this.rng, plan, accuracy, this.lastBall.repeats, rival, ballsLeft(this.state), this.stage.field));
  }
  /** Online, the bowler sees the ball once the batter has played it. */
  private stepSent(plan: BowlPlan) {
    const played = this.setup.online?.result(ballNumber(this.state));
    if (played) this.startFlight(plan, played.shot && { ...played.shot, power: 1 });
  }
  private get remote(): PlayedMessage | null { return this.setup.online && !this.batting ? this.setup.online.result(ballNumber(this.state)) : null; }

  private startFlight(plan: BowlPlan, answer: FlightPhase['answer']) {
    const delivery = createDelivery(plan);
    this.last.delivery = delivery;
    this.go({ name: 'flight', plan, delivery, bounced: false, answer, tried: false });
    this.stage.ball.visible = this.stage.bounceSpot.visible = true;
    this.stage.bounceSpot.position.set(plan.bounceX, 0.04, plan.bounceZ);
    this.updateHud();
  }

  private stepFlight(phase: FlightPhase, dt: number): boolean {
    const { delivery, answer } = phase;
    const p = delivery.at(this.clock);
    this.stage.ball.position.set(p.x, p.y, p.z);
    if (!phase.bounced && this.clock > delivery.bounceTime) { phase.bounced = true; this.engine.audio.bounce(); }
    const meet = delivery.at(delivery.hitTime);
    const left = delivery.hitTime - this.clock;
    const wide = delivery.isWide && (!this.batting || this.setup.online !== null);
    this.stage.shuffleTo(meet.x, dt);
    if (!this.swing) this.stage.backlift(dt);
    if (this.batting && !this.swing) this.stage.showTiming(meet, left, this.engine.camera);
    else this.stage.hideTiming();
    if (answer && !this.swing && !(wide && !this.setup.online) && left <= answer.early) this.swing = { shot: answer, since: 0 };

    // An early swing still meets the ball when it arrives. A late one meets it straight away.
    if (this.swing && !phase.tried && left <= Math.min(0, this.swing.shot.early)) {
      phase.tried = true;
      const { shot } = this.swing;
      const { choice, difficulty, standardKit, online } = this.setup;
      const help = choice === 'practice' ? 1.25 : choice === 0 ? 1.15 : 1;
      const gloves = game().save.gloves && !standardKit ? GLOVES.room : 1;
      const power = answer ? answer.power : this.batType.power;
      const room = answer || online ? 1 : gloves * help * difficulty.room;
      const at = delivery.at(delivery.hitTime - Math.min(0, shot.early));
      const hit = playShot(online ? this.ballRng(3) : this.rng, shot, at, power, room);
      if (hit) { this.follow(hit, at); return !this.batting; }
    }
    if (this.clock < delivery.stumpsTime) return false;
    if (wide) this.score({ kind: 'wide' }, 'Wide', 'One extra run');
    else if (delivery.hitsStumps) {
      this.stage.knockStumps(1);
      this.last.worthIt = true;
      this.score({ kind: 'out' }, 'Out!', 'Bowled');
    } else this.score({ kind: 'runs', runs: 0 }, this.swing ? 'Missed it' : 'Left alone');
    return false;
  }

  private follow(hit: Hit, at: { x: number; y: number; z: number }) {
    const { online, rival, difficulty, state: { format } } = this.setup;
    const flight = traceFlight(at, hit.velocity);
    const from = this.stage.spots();
    const computerFields = this.batting && !online;
    const [speed, hands] = computerFields ? [rival.fieldSpeed, 0.8 + rival.batting * 0.07] : [6, 0.9];
    const result = resolvePlay(online ? this.ballRng(4) : this.rng, flight, from, speed, hands);
    const end = result.kind === 'boundary' ? flight.path[flight.ropeStep]! : result.pickup.point;
    const length = Math.hypot(end.x, end.z - 8) || 1;
    this.following = { x: end.x / length, z: (end.z - 8) / length };
    const called = online ? [...(this.remote?.calls ?? [])] : this.batting && !(difficulty.autoRun && format !== 'duel') ? [] : null;
    const play: PlayPhase = { name: 'play', flight, result, hit, from, direction: this.following, calls: difficulty.autoRun && !online ? null : called, thrown: false };
    this.last.play = play;
    this.go(play);
    this.stage.hideTiming();
    this.stage.bounceSpot.visible = false;
    this.engine.audio.bat(hit.quality);
    if (hit.quality > 0.8) this.engine.audio.cheer(0.25);
    if (hit.timing === 'Perfect') this.engine.confetti.burst(at.x, at.y, at.z, 14, 3);
    this.updateHud();
  }

  private stepPlay(phase: PlayPhase, dt: number) {
    const { result, hit } = phase;
    this.drawPlay(phase, dt);
    if (phase.calls) this.updateHud(); // only does work when something has changed
    if (this.clock < result.endTime) return;

    if (result.kind === 'caught') { this.last.worthIt = true; return this.score({ kind: 'out' }, 'Out!', `Caught off ${/^[aeiou]/.test(hit.shotName) ? 'an' : 'a'} ${hit.shotName}`); }
    let { runs } = result;
    if (phase.calls && result.kind === 'fielded') {
      const called = finishRuns(runningAt(phase.calls, result.endTime), result.endTime);
      runs = called.runs;
      if (called.runOut) {
        this.stage.knockStumps(result.pickup.point.z < 0 ? 0 : 1);
        return this.score({ kind: 'out', runs }, 'Run out!', runs ? `${runs} completed first` : 'The throw beat the batter home');
      }
    }
    this.last.worthIt = runs === 6;
    const dropped = result.kind === 'fielded' && result.dropped;
    this.score({ kind: 'runs', runs }, headline(runs), `${hit.timing === 'Perfect' ? `Perfect ${hit.shotName}` : `${hit.timing} on the ${hit.shotName}`}. ${dropped ? 'Dropped!' : describeRuns(runs)}`);
  }

  /** Puts the ball and everyone in the right place for this moment. Replays use it too. */
  private drawPlay(phase: PlayPhase, dt: number) {
    const { flight, result, from } = phase;
    const t = this.clock;
    const step = Math.min(flight.path.length - 1, Math.floor(t * STEPS_PER_SECOND));
    const pickup = result.kind === 'boundary' ? null : result.pickup;
    let ball: { x: number; y: number; z: number } = flight.path[step]!;

    if (pickup && t >= pickup.time) {
      this.stage.hideTrail();
      const { point } = pickup;
      const dropped = result.kind === 'fielded' && result.dropped;
      const hold = dropped ? 1.6 : 0.35;
      const thrown = clamp((t - pickup.time - hold) / Math.max(0.2, result.endTime - pickup.time - hold), 0, 1);
      phase.thrown = thrown > 0;
      if (result.kind === 'caught') ball = { x: point.x, y: 1.6, z: point.z };
      else if (dropped && !thrown) ball = { x: point.x + 0.6, y: Math.max(0.1, 1.6 - (t - pickup.time) * 5), z: point.z };
      else ball = { x: lerp(point.x, 0, thrown), y: lerp(dropped ? 0.1 : 1, 1.2, thrown) + Math.sin(thrown * Math.PI) * 2.4, z: lerp(point.z, point.z < 0 ? -9 : 9, thrown) };
    } else this.stage.drawTrail(flight.path, step);
    this.stage.ball.position.set(ball.x, ball.y, ball.z);

    this.stage.fielders.forEach((f, i) => {
      if (i === pickup?.fielder) {
        const start = from[i]!;
        const run = clamp((t - 0.3) / Math.max(0.05, pickup.time - 0.3), 0, 1);
        f.place(lerp(start.x, pickup.point.x, run), lerp(start.z, pickup.point.z, run));
        if (run < 1) { f.face(pickup.point.x, pickup.point.z + 0.001); f.animate(6, dt); }
        else { f.face(0, 0); f.animate(0, dt); if (result.kind === 'caught') f.raiseArms(-2.7); }
        return;
      }
      const dx = ball.x - f.position.x;
      const dz = ball.z - f.position.z;
      const distance = Math.hypot(dx, dz);
      f.face(ball.x, ball.z);
      const chasing = i < BOWLER && distance > 4 && distance < 26 && t > 0.3 && t < 3;
      if (chasing) f.place(f.position.x + (dx / distance) * 3.4 * dt, f.position.z + (dz / distance) * 3.4 * dt);
      f.animate(chasing ? 4 : 0, dt);
    });
    if (phase.calls) {
      const now = runningAt(phase.calls, t);
      const progress = runProgress(now, t);
      if (progress > 0) this.stage.runBetween(progress, now.startedAt !== null, dt);
      document.documentElement.style.setProperty('--run', `${now.startedAt === null ? 0 : (progress - now.completed) * 100}%`);
    } else if (result.kind === 'fielded' && result.runs) {
      const progress = clamp((t - 0.25) / (result.endTime - 0.35), 0, 1) * result.runs;
      this.stage.runBetween(progress, progress > 0 && progress < result.runs, dt);
    }
  }

  private score(seen: BallResult, big: string, small = '') {
    const { online, countStats } = this.setup;
    const { batting, remote } = this;
    const ball = remote?.ball ?? seen; // online, the batter's device has the last word
    if (online && batting) {
      const calls = this.last.play?.calls ?? [];
      online.send({ type: 'played', n: ballNumber(this.state), shot: this.swing?.shot ?? null, calls, ball });
    }
    this.state = applyBall(this.state, ball);
    this.ballsFaced++;
    this.go({ name: 'after' });
    callout(big, small, 1.7);
    if (countStats) {
      const { stats } = game().save;
      updateSave({ stats: batting ? afterBatting(stats, ball, this.last.play?.hit.timing === 'Perfect') : afterBowling(stats, this.innings.log) });
    }
    this.updateHud();
    const { audio, confetti, world } = this.engine;
    const at = this.stage.ball.position;
    if (ball.kind === 'out') {
      audio.wicket();
      audio.cheer(batting ? 0.12 : 0.5);
      if (!batting) { world.crowd.cheer(2.5); confetti.burst(0, 1, 8, 30, 5); }
    } else if (ball.kind === 'runs' && ball.runs >= 4) {
      audio.cheer(batting ? 0.6 : 0.2);
      if (batting) { world.crowd.cheer(3); confetti.burst(at.x, 3, at.z, 50, 7); }
    }
  }

  // ---------- between balls ----------
  private afterBall() {
    if (this.last.worthIt && game().save.replays && !this.setup.online) return this.startReplay();
    this.nextStep();
  }
  private startReplay() {
    const { play, delivery } = this.last;
    const bowled = !play;
    this.stage.hideTiming();
    this.stage.bounceSpot.visible = false;
    if (play) this.stage.rewind(play.from);
    else this.stage.resetStumps();
    this.stage.ball.visible = true;
    this.go({ name: 'replay', bowled }, bowled ? delivery!.stumpsTime - 0.55 : 0);
    this.following = play?.direction ?? null;
    this.updateHud();
  }
  private stepReplay(bowled: boolean, dt: number) {
    const first = this.clock - dt <= (bowled ? this.last.delivery!.stumpsTime - 0.55 : 0);
    const slow = dt * REPLAY_SPEED;
    this.clock += slow - dt;
    if (bowled) {
      const { delivery } = this.last;
      const before = this.clock - slow < delivery!.stumpsTime;
      const p = delivery!.at(this.clock);
      this.stage.ball.position.set(p.x, p.y, p.z);
      if (before && this.clock >= delivery!.stumpsTime) { this.stage.knockStumps(1); this.engine.audio.wicket(); }
      this.stage.idle(slow);
      this.stage.holdBat();
      this.camera.besideStumps();
    } else {
      this.drawPlay(this.last.play!, slow);
      this.stage.swingBat(this.clock);
      this.camera.besideBall(this.stage.ball.position, this.last.play!.direction);
    }
    this.stage.update(slow);
    this.camera.update(dt, first);
    const end = bowled ? this.last.delivery!.stumpsTime + 0.7 : Math.min(REPLAY_LIMIT * REPLAY_SPEED, this.last.play!.result.endTime);
    if (this.clock >= end) this.nextStep();
  }
  private nextStep() {
    const { state, setup } = this;
    if (state.status === 'playing') return this.nextBall();
    this.go({ name: 'waiting' });
    this.updateHud();
    if (state.status === 'break') return this.changeInnings();
    const cheer = state.status === 'won' || setup.state.format === 'duel';
    if (cheer) this.celebrate();
    else this.engine.audio.lose();
    if (setup.countStats) updateSave({ stats: afterMatch(game().save.stats, state) });
    showResult(this.engine, setup, state);
  }
  private changeInnings() {
    const { rivals, target, ballsPerInnings, format } = this.state;
    const next = () => this.engine.fadeTo(() => { this.state = startChase(this.state); this.startInnings(); });
    if (this.setup.online) return next();
    const chase = `${target} from ${ballsPerInnings} balls`;
    const { rivals: one, player: two } = this.setup.sides;
    if (format === 'duel') return say('Swap over', `${one.name} made ${rivals.runs}. Pass the phone to ${two.name}, who needs ${chase}. The same balls are on their way.`, [{ label: `${two.name} is ready`, onPick: next }]);
    say('Innings over', `The ${one.name} made ${rivals.runs}. You need ${chase}.`, [{ label: 'Go and bat', onPick: next }]);
  }
  private celebrate() {
    this.engine.audio.win();
    this.engine.world.crowd.cheer(5);
    for (let i = 0; i < 4; i++) setTimeout(() => this.engine.confetti.burst(Math.random() * 16 - 8, 5, Math.random() * 12 - 6, 40, 8), i * 350);
  }

  // ---------- what the interface shows ----------
  /** The room calls this when somebody joins, leaves or reconnects. */
  refresh() { this.updateHud(); }

  private hint(step: MatchHud['bowlStep'], run: MatchHud['run']) {
    const { touch } = this.engine.input;
    const { online } = this.setup;
    const waiting = online && game().online?.here[1 - online.seat] === false;
    const other = online ? (game().online?.names[1 - online.seat] ?? 'your friend') : '';
    if (this.phase.name === 'replay') return touch ? 'Tap to skip' : 'Click or press Space to skip';
    if (waiting) return `Waiting for ${other} to reconnect`;
    if (run) {
      if (this.phase.name === 'play' && this.phase.thrown) return 'Here comes the throw!';
      return this.ballsFaced < 4 ? (touch ? 'Tap Run if you can beat the throw' : 'Press Space to run if you can beat the throw') : '';
    }
    if (this.batting) {
      if (online && this.phase.name === 'ready' && !online.plan(ballNumber(this.state))) return `${other} is getting ready to bowl`;
      return this.ballsFaced < 4 ? (touch ? 'Swipe where you want the ball to go, just as the ring closes' : 'Hold an arrow key to aim. Press Space as the ring closes') : '';
    }
    if (this.phase.name === 'sent') return `${other} is facing your ball`;
    if (step === 'aim') return touch ? 'Drag to aim, then tap Bowl' : 'Drag or use arrow keys to aim. Space to bowl';
    return step === 'meter' ? 'Stop it in the green' : '';
  }
  private updateHud() {
    const { state, innings, batting } = this;
    const left = ballsLeft(state);
    const { name } = this.phase;
    const step: MatchHud['bowlStep'] = name === 'ready' ? 'aim' : name === 'runUp' ? (this.accuracy === null ? 'meter' : 'locked') : 'live';
    let run: MatchHud['run'] = null;
    if (this.phase.name === 'play' && this.phase.calls && batting) {
      const now = runningAt(this.phase.calls, this.clock);
      run = now.startedAt === null ? 'ready' : now.again ? 'again' : 'running';
    }
    const who = state.format === 'chase' || (state.format === 'cup' && batting) ? '' : `${this.batters.name}: `;
    const info = who + (state.target ? `${runsNeeded(state)} to win, ${plural(left, 'ball')}` : `${plural(left, 'ball')} left`);
    const hud: MatchHud = {
      score: `${innings.runs}/${innings.wickets}`, info, log: innings.log.slice(-6), hint: this.hint(step, run),
      role: name === 'replay' || name === 'waiting' ? 'watch' : batting ? 'bat' : 'bowl', inTheAir: this.inTheAir, bowlKind: this.bowlKind, bowlStep: step, run, replay: name === 'replay',
    };
    const key = JSON.stringify(hud);
    if (key === this.hudKey && game().match) return;
    this.hudKey = key;
    setGame({ match: hud });
    this.engine.world.showScore(this.batters.name, `${innings.runs} / ${innings.wickets}`, state.target ? `Target ${state.target}` : `${left} balls left`);
  }
}
