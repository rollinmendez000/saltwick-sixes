import { challengeFor, currentStreak, dailyCoins, dayKey, recordWin, type DailyChallenge } from '@/content/daily';
import { DIFFICULTIES, type Difficulty } from '@/content/difficulty';
import { RIVALS, type Rival } from '@/content/rivals';
import { BATS, GLOVES } from '@/content/shop';
import type { Engine } from '@/engine/Engine';
import { clamp, lerp } from '@/engine/math';
import {
  advanceRuns, applyBall, ballsLeft, callRun, createChase, createDelivery, createMatch, finishRuns, noRuns, planPlayerDelivery, planRivalDelivery, planRivalShot,
  playShot, resolvePlay, runProgress, runsNeeded, seeded, startChase, STEPS_PER_SECOND, traceFlight,
  type BallResult, type BowlKind, type BowlPlan, type Delivery, type Flight, type Hit, type MatchState, type PlayResult, type Rng, type Running, type Shot, type Spot,
} from '@/rules';
import { callout, game, isPaused, say, setGame, updateSave, type MatchHud } from '@/state/store';
import { MatchCamera } from './match/MatchCamera';
import { BOWLER, Stage } from './match/Stage';
import { describeRuns, headline } from './match/words';
import type { Mode } from './Mode';

const RUN_UP = 1.45;
const AFTER_BALL = 1.55;
const PRACTICE_TARGET = 12;
/** A place on the cup ladder, or one of the special matches. */
export type MatchChoice = number | 'practice' | 'daily';
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const meterAt = (time: number) => 0.5 - 0.5 * Math.cos(time * 4.6);

type Phase =
  | { name: 'ready' }
  | { name: 'runUp' }
  | { name: 'flight'; plan: BowlPlan; delivery: Delivery; bounced: boolean; answer: (Shot & { power: number }) | null; tried: boolean }
  | { name: 'play'; flight: Flight; result: PlayResult; hit: Hit; from: Spot[]; running: Running | null; thrown: boolean }
  | { name: 'after' }
  | { name: 'waiting' };

/** Turns the pure rules into a match you can watch and play. */
export class MatchMode implements Mode {
  private stage: Stage;
  private camera: MatchCamera;
  private rng: Rng = Math.random;
  private state: MatchState = createChase(PRACTICE_TARGET, 6);
  private rival: Rival = RIVALS[0]!;
  private choice: MatchChoice = 'practice';
  private difficulty: Difficulty = DIFFICULTIES.normal;
  private daily: DailyChallenge | null = null;
  private phase: Phase = { name: 'waiting' };
  private clock = 0;
  private following: Spot | null = null;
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
    this.choice = choice;
    this.rng = seeded(Date.now());
    this.daily = choice === 'daily' ? challengeFor(dayKey()) : null;
    // Everyone plays the daily challenge on the same terms.
    const level = this.difficulty = DIFFICULTIES[this.daily ? 'normal' : game().save.difficulty];
    const team = this.daily ? RIVALS[this.daily.rival]! : choice === 'practice' ? { ...RIVALS[0]!, pace: 13.5 } : RIVALS[choice as number]!;
    this.rival = { ...team, pace: team.pace * level.pace, batting: team.batting * level.rivalBatting };
    this.state = this.daily ? createChase(this.daily.target, this.daily.balls, this.daily.wickets) : choice === 'practice' ? createChase(PRACTICE_TARGET, 6) : createMatch(team.overs);
    this.ballsFaced = 0;
  }
  enter() {
    setGame({ screen: 'match' });
    this.startInnings();
  }
  exit() {
    this.phase = { name: 'waiting' };
    this.stage.dismiss();
    setGame({ match: null, callout: null });
  }
  focus() { return this.phase.name === 'play' ? this.stage.ball.position : { x: 0, z: 0 }; }

  private get batting() { return this.state.innings === 'player'; }
  private get practice() { return this.choice === 'practice'; }
  private get batType() { return BATS[this.daily ? 0 : game().save.bat]!; }
  private go(phase: Phase, clock = 0) { this.phase = phase; this.clock = clock; }

  private startInnings() {
    this.stage.cast(this.rival.kit, this.batting, this.batType.colour);
    this.inTheAir = false;
    this.nextBall(2.2);
    if (this.practice) callout('Net practice', `${PRACTICE_TARGET} runs from six balls`, 2.4);
    else if (this.daily) callout('Daily challenge', `${this.daily.target} runs from ${this.daily.balls} balls`, 2.6);
    else if (this.batting) callout('Your turn to bat', `${this.state.target} to win`, 2.6);
    else callout('You bowl first', `Keep the ${this.rival.name} quiet`, 2.6);
  }
  private nextBall(pause = 0.7) {
    this.go({ name: 'ready' }, -pause);
    this.swing = this.following = this.accuracy = null;
    const { balls } = this.state[this.state.innings];
    this.stage.takeGuard(balls % 6 === 0 ? this.ballRng(balls, 1) : null, this.batting);
    this.updateHud();
  }

  /** In the daily challenge every ball has its own seed, so each player faces the same deliveries and fields. */
  private ballRng(ball: number, use: number): Rng { return this.daily ? seeded(this.daily.seed + ball * 101 + use) : this.rng; }

  // ---------- controls ----------
  pressRun() {
    if (this.phase.name !== 'play' || !this.phase.running || isPaused()) return;
    this.phase.running = callRun(this.phase.running, this.clock);
    this.engine.audio.tap();
    this.updateHud();
  }
  setInTheAir(value: boolean) { this.inTheAir = value; this.updateHud(); }
  setBowlKind(kind: BowlKind) { if (this.phase.name === 'ready') { this.bowlKind = kind; this.updateHud(); } }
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
    say('Leave the match?', this.practice ? 'Nell will be waiting when you’re ready.' : this.daily ? 'You can try today’s challenge as often as you like.' : 'This match won’t count, and you can start it again.', [
      { label: 'Leave', onPick: () => this.engine.returnToTown() }, { label: 'Keep playing', quiet: true },
    ]);
  }
  pointerDown(e: PointerEvent) { if (!isPaused()) this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, aimX: this.aim.x, aimZ: this.aim.z }; }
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
    if (code !== 'Space') return;
    if (!this.batting) return this.pressBowl();
    if (this.phase.name === 'play') return this.pressRun();
    const { x, y } = this.engine.input.direction();
    this.hitNow(x || y ? Math.atan2(x, y) : 0);
  }
  private aimAt(x: number, z: number) { this.aim = { x: clamp(x, -0.7, 0.8), z: clamp(z, -1, 6.3) }; }

  // ---------- the loop ----------
  update(dt: number) {
    if (this.phase.name === 'waiting') this.stage.idle(dt);
    else if (!isPaused()) this.advance(dt);
  }
  private advance(dt: number) {
    this.clock += dt;
    if (this.phase.name !== 'play') this.stage.idle(dt, this.phase.name === 'runUp' ? this.stage.fielders[BOWLER] : undefined);
    let cut = false;
    switch (this.phase.name) {
      case 'ready': cut = this.stepReady(dt); break;
      case 'runUp': this.stepRunUp(dt); break;
      case 'flight': cut = this.stepFlight(this.phase, dt); break;
      case 'play': this.stepPlay(this.phase, dt); break;
      case 'after': if (this.clock > AFTER_BALL) return this.afterBall(); break;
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
      if (this.clock > 0.35) this.go({ name: 'runUp' });
    } else {
      const { x, y } = this.engine.input.direction();
      if (x || y) this.aimAt(this.aim.x - x * dt, this.aim.z + y * dt * 4.8);
      this.stage.bounceSpot.visible = true;
      this.stage.bounceSpot.position.set(this.aim.x, 0.04, this.aim.z);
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
    let plan: BowlPlan;
    let answer: (Shot & { power: number }) | null = null;
    if (this.batting) plan = planRivalDelivery(this.ballRng(this.state.player.balls, 2), this.rival.pace);
    else {
      const accuracy = this.accuracy ?? 0.25;
      const key = `${this.bowlKind}${Math.floor(this.aim.z / 2)}`;
      this.lastBall = { key, repeats: key === this.lastBall.key ? this.lastBall.repeats + 1 : 0 };
      plan = planPlayerDelivery(this.rng, this.bowlKind, this.aim.x, this.aim.z, accuracy);
      answer = planRivalShot(this.rng, plan, accuracy, this.lastBall.repeats, this.rival, ballsLeft(this.state));
    }
    this.go({ name: 'flight', plan, delivery: createDelivery(plan), bounced: false, answer, tried: false });
    this.stage.ball.visible = this.stage.bounceSpot.visible = true;
    this.stage.bounceSpot.position.set(plan.bounceX, 0.04, plan.bounceZ);
    this.updateHud();
  }

  private stepFlight(phase: Extract<Phase, { name: 'flight' }>, dt: number): boolean {
    const { delivery, answer } = phase;
    const p = delivery.at(this.clock);
    this.stage.ball.position.set(p.x, p.y, p.z);
    if (!phase.bounced && this.clock > delivery.bounceTime) { phase.bounced = true; this.engine.audio.bounce(); }
    const meet = delivery.at(delivery.hitTime);
    const left = delivery.hitTime - this.clock;
    const wide = !this.batting && delivery.isWide;
    this.stage.shuffleTo(meet.x, dt);
    if (!this.swing) this.stage.backlift(dt);
    if (this.batting && !this.swing) this.stage.showTiming(meet, left, this.engine.camera);
    else this.stage.hideTiming();
    if (answer && !this.swing && !wide && left <= answer.early) this.swing = { shot: answer, since: 0 };

    // An early swing still meets the ball when it arrives. A late one meets it straight away.
    if (this.swing && !phase.tried && left <= Math.min(0, this.swing.shot.early)) {
      phase.tried = true;
      const help = this.practice ? 1.25 : this.choice === 0 ? 1.15 : 1;
      const gloves = game().save.gloves && !this.daily ? GLOVES.room : 1;
      const power = answer ? answer.power : this.batType.power;
      const room = answer ? 1 : gloves * help * this.difficulty.room;
      const hit = playShot(this.rng, this.swing.shot, p, power, room);
      if (hit) { this.follow(hit, p); return !this.batting; }
    }
    if (this.clock < delivery.stumpsTime) return false;
    if (wide) this.score({ kind: 'wide' }, 'Wide', 'One extra run');
    else if (delivery.hitsStumps) { this.stage.knockStumps(1); this.score({ kind: 'out' }, 'Out!', 'Bowled'); }
    else this.score({ kind: 'runs', runs: 0 }, this.swing ? 'Missed it' : 'Left alone');
    return false;
  }

  private follow(hit: Hit, at: { x: number; y: number; z: number }) {
    const flight = traceFlight(at, hit.velocity);
    const from = this.stage.spots();
    const [speed, hands] = this.batting ? [this.rival.fieldSpeed, 0.8 + this.rival.batting * 0.07] : [6, 0.9];
    const result = resolvePlay(this.rng, flight, from, speed, hands);
    const end = result.kind === 'boundary' ? flight.path[flight.ropeStep]! : result.pickup.point;
    const length = Math.hypot(end.x, end.z - 8) || 1;
    this.following = { x: end.x / length, z: (end.z - 8) / length };
    this.go({ name: 'play', flight, result, hit, from, running: this.batting && !this.difficulty.autoRun ? noRuns() : null, thrown: false });
    this.stage.hideTiming();
    this.stage.bounceSpot.visible = false;
    this.engine.audio.bat(hit.quality);
    if (hit.quality > 0.8) this.engine.audio.cheer(0.25);
    if (hit.quality === 1) this.engine.confetti.burst(at.x, at.y, at.z, 14, 3);
    this.updateHud();
  }

  private stepPlay(phase: Extract<Phase, { name: 'play' }>, dt: number) {
    const { flight, result, hit, from } = phase;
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
      if (!phase.thrown && thrown > 0) { phase.thrown = true; this.updateHud(); }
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
    if (phase.running) {
      const now = advanceRuns(phase.running, t);
      if (now !== phase.running) { phase.running = now; this.updateHud(); }
      const progress = runProgress(now, t);
      if (progress > 0) this.stage.runBetween(progress, now.startedAt !== null, dt);
      document.documentElement.style.setProperty('--run', `${now.startedAt === null ? 0 : (progress - now.completed) * 100}%`);
    } else if (result.kind === 'fielded' && result.runs) {
      const progress = clamp((t - 0.25) / (result.endTime - 0.35), 0, 1) * result.runs;
      this.stage.runBetween(progress, progress > 0 && progress < result.runs, dt);
    }

    if (t < result.endTime) return;
    if (result.kind === 'caught') return this.score({ kind: 'out' }, 'Out!', 'Caught');
    const timing = this.batting ? `${hit.timing} timing. ` : '';
    let runs = result.runs;
    if (phase.running && result.kind === 'fielded') {
      const called = finishRuns(phase.running, result.endTime);
      runs = called.runs;
      if (called.runOut) {
        this.stage.knockStumps(result.pickup.point.z < 0 ? 0 : 1);
        return this.score({ kind: 'out', runs }, 'Run out!', runs ? `${runs} completed first` : 'The throw beat you home');
      }
    }
    this.score({ kind: 'runs', runs }, headline(runs), timing + (result.kind === 'fielded' && result.dropped ? 'Dropped!' : describeRuns(runs)));
  }

  private score(ball: BallResult, big: string, small = '') {
    this.state = applyBall(this.state, ball);
    this.ballsFaced++;
    this.go({ name: 'after' });
    callout(big, small, 1.7);
    this.updateHud();
    const { audio, confetti, world } = this.engine;
    const at = this.stage.ball.position;
    if (ball.kind === 'out') {
      audio.wicket();
      audio.cheer(this.batting ? 0.12 : 0.5);
      if (!this.batting) { world.crowd.cheer(2.5); confetti.burst(0, 1, 8, 30, 5); }
    } else if (ball.kind === 'runs' && ball.runs >= 4) {
      audio.cheer(this.batting ? 0.6 : 0.2);
      if (this.batting) { world.crowd.cheer(3); confetti.burst(at.x, 3, at.z, 50, 7); }
    }
  }

  private afterBall() {
    const { status, rivals, target, ballsPerInnings } = this.state;
    if (status === 'playing') return this.nextBall();
    this.go({ name: 'waiting' });
    if (status === 'break') {
      return say('Innings over', `The ${this.rival.name} made ${rivals.runs}. You need ${target} from ${ballsPerInnings} balls.`, [
        { label: 'Go and bat', onPick: () => this.engine.fadeTo(() => { this.state = startChase(this.state); this.startInnings(); }) },
      ]);
    }
    if (status === 'won') this.celebrate();
    else this.engine.audio.lose();
    if (this.daily) this.endDaily(this.daily, status === 'won');
    else if (this.practice) this.endPractice(status === 'won');
    else this.endMatch();
  }
  private celebrate() {
    this.engine.audio.win();
    this.engine.world.crowd.cheer(5);
    for (let i = 0; i < 4; i++) setTimeout(() => this.engine.confetti.burst(Math.random() * 16 - 8, 5, Math.random() * 12 - 6, 40, 8), i * 350);
  }
  private endPractice(won: boolean) {
    const back = { label: 'Back to town', onPick: () => this.engine.returnToTown() };
    if (!won) return say('Nell, club captain', `${this.state.player.runs} runs. Watch the ring and swing just as it closes. Another go?`, [{ label: 'Try again', onPick: () => this.engine.playMatch('practice') }, { ...back, quiet: true }]);
    const first = !game().save.practised;
    if (first) { updateSave({ practised: true }); this.engine.pay(15); }
    say('Nell, club captain', first ? 'That’ll do nicely! You’re in the team. Here are 15 coins for Ivy’s shop. Come and find me when you’re ready for a match.' : 'Clean as a whistle. You’re ready.', [back]);
  }
  private endDaily(challenge: DailyChallenge, won: boolean) {
    const back = { label: 'Back to town', onPick: () => this.engine.returnToTown() };
    const again = { label: 'Try again', onPick: () => this.engine.playMatch('daily') };
    const { player } = this.state;
    if (!won) return say('Daily challenge', `${player.runs} of ${challenge.target}. The same balls are coming next time, so you know what to expect.`, [again, { ...back, quiet: true }]);
    const { daily } = game().save;
    if (daily.lastWon === challenge.key) return say('Daily challenge', `Won again, with ${plural(ballsLeft(this.state), 'ball')} to spare. A new one arrives tomorrow.`, [back]);
    const record = recordWin({ ...daily, streak: currentStreak(daily, challenge.key) }, challenge.key);
    updateSave({ daily: record });
    this.engine.pay(dailyCoins(record.streak));
    say('Challenge complete!', `${player.runs} runs with ${plural(ballsLeft(this.state), 'ball')} to spare earns you ${dailyCoins(record.streak)} coins. ${record.streak > 1 ? `That’s ${record.streak} days in a row!` : 'Win tomorrow’s too for a bigger prize.'}`, [back]);
  }
  private endMatch() {
    const { status, rivals, player } = this.state;
    const index = this.choice as number;
    const back = { label: 'Back to town', onPick: () => this.engine.returnToTown() };
    if (status !== 'won') {
      return say(status === 'tied' ? 'Scores level' : 'Not this time', status === 'tied' ? 'So close! A tie means a replay.' : `The ${this.rival.name} win by ${rivals.runs - player.runs} runs. Better kit from Ivy’s shop could help${this.difficulty === DIFFICULTIES.easy ? '' : ', or pick an easier level in the menu'}.`, [
        { label: 'Play again', onPick: () => this.engine.playMatch(index) }, { ...back, quiet: true },
      ]);
    }
    const first = index === game().save.beaten;
    const coins = Math.round((first ? this.rival.prize : 15) * this.difficulty.coins);
    if (first) updateSave({ beaten: index + 1 });
    this.engine.pay(coins);
    if (first && index === RIVALS.length - 1) {
      return say('Tide Cup champions!', `The Grand Hotel hands over the cup, slightly tearfully. Saltwick keeps its ground, and your name goes on the club house wall. ${coins} coins are yours, too.`, [{ ...back, label: 'Celebrate in town' }]);
    }
    say('You won!', `You beat the ${this.rival.name} with ${plural(ballsLeft(this.state), 'ball')} to spare and earned ${coins} coins.`, [back]);
  }

  // ---------- what the interface shows ----------
  private updateHud() {
    const innings = this.state[this.state.innings];
    const left = ballsLeft(this.state);
    const { touch } = this.engine.input;
    const step: MatchHud['bowlStep'] = this.phase.name === 'ready' ? 'aim' : this.phase.name === 'runUp' ? (this.accuracy === null ? 'meter' : 'locked') : 'live';
    const running = this.phase.name === 'play' ? this.phase.running : null;
    const run: MatchHud['run'] = !running ? null : running.startedAt === null ? 'ready' : running.again ? 'again' : 'running';
    let hint = '';
    if (running) {
      if (this.phase.name === 'play' && this.phase.thrown) hint = 'Here comes the throw!';
      else if (this.ballsFaced < 4) hint = touch ? 'Tap Run if you can beat the throw' : 'Press Space to run if you can beat the throw';
    } else if (this.batting) {
      if (this.ballsFaced < 4) hint = touch ? 'Swipe where you want the ball to go, just as the ring closes' : 'Hold an arrow key to aim. Press Space as the ring closes';
    } else if (step === 'aim') hint = touch ? 'Drag to aim, then tap Bowl' : 'Drag or use arrow keys to aim. Space to bowl';
    else if (step === 'meter') hint = 'Stop it in the green';
    const info = this.batting ? `${runsNeeded(this.state)} to win, ${plural(left, 'ball')}` : `${this.rival.name}, ${plural(left, 'ball')} left`;
    setGame({ match: { score: `${innings.runs}/${innings.wickets}`, info, log: innings.log.slice(-6), hint, role: this.batting ? 'bat' : 'bowl', inTheAir: this.inTheAir, bowlKind: this.bowlKind, bowlStep: step, run } });
    this.engine.world.showScore(this.batting ? 'Saltwick' : this.rival.name, `${innings.runs} / ${innings.wickets}`, this.batting ? `Target ${this.state.target}` : `${left} balls left`);
  }
}
