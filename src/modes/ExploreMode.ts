import type * as THREE from 'three';
import { findOutfit } from '@/content/outfits';
import { RIVALS } from '@/content/rivals';
import { ALL_BALLS_COINS, LOST_BALLS, LOST_BALL_COINS, STROLLS, TIPS, TOWNSFOLK, type Townsperson } from '@/content/town';
import { Batch } from '@/engine/Batch';
import type { Engine } from '@/engine/Engine';
import { choose, clamp, flatDistance, lerp, random, turnBetween } from '@/engine/math';
import type { Spot } from '@/rules/types';
import { awardTrophy, callout, game, isPaused, say, setGame, updateSave } from '@/state/store';
import { Person } from '@/world/Person';
import { talkTo } from './conversations';
import { ErrandRunner } from './ErrandRunner';
import type { Mode } from './Mode';

const TALK_DISTANCE = 3.4;
const STICK_RADIUS = 50;
interface Local { person: Person; route: readonly [Spot, Spot]; heading: 0 | 1; wait: number }

export class ExploreMode implements Mode {
  private me: Person;
  private wearing = '';
  private untilTrophy = 1.5;
  private folk: { data: Townsperson; person: Person }[];
  private locals: Local[];
  private lostBalls: THREE.Mesh[];
  private marker: THREE.Mesh;
  private errands: ErrandRunner;
  private speed = 0;
  private yaw = 0; // the way the camera looks
  private pitch = 0.34;
  private distance = 8;
  private stick: { id: number; startX: number; startY: number; x: number; y: number } | null = null;
  private look: { id: number; x: number; y: number } | null = null;
  private near: { person: Person; data: Townsperson | null } | null = null;

  constructor(private engine: Engine) {
    const { scene } = engine;
    this.me = this.dress(game().save.outfit);
    this.errands = new ErrandRunner(engine);
    this.folk = TOWNSFOLK.map((data) => ({ data, person: new Person(data.look).place(data.x, data.z) }));
    this.locals = STROLLS.map((route, i) => ({
      person: new Person({ hat: i % 2 ? 'straw' : undefined, longHair: i % 3 === 0, legs: choose(['#3d7f8c', '#5b6d8a', '#fff8ec']) }).place(route[0].x, route[0].z),
      route, heading: 1, wait: 0,
    }));
    for (const p of [...this.folk.map((f) => f.person), ...this.locals.map((l) => l.person)]) scene.add(p.group);
    this.lostBalls = LOST_BALLS.map(({ x, z }) => {
      const ball = new Batch().add('sphere', '#d3322a', [0, 0, 0], [0.3, 0.3, 0.3]).add('cylinder', '#ffffff', [0, 0, 0], [0.31, 0.05, 0.31]).build();
      ball.position.set(x, 0.8, z);
      scene.add(ball);
      return ball;
    });
    this.marker = new Batch().add('cone', '#ff6246', [0, 0, 0], [0.34, 0.7, 0.34], [Math.PI, 0, 0]).add('cylinder', '#ffffff', [0, 0.4, 0], [0.36, 0.1, 0.36]).build({ shadows: false });
    scene.add(this.marker);
    this.showCast(false); // a match can start straight from the title screen
  }

  /** Puts the player in an outfit, keeping them where they stand. */
  private dress(id: string) {
    const { shirt, trim, cap } = findOutfit(id);
    const person = new Person({ shirt, trim, cap, hat: 'cap', hair: '#3a2a22', skin: '#d99a6c' });
    if (this.me) {
      person.group.position.copy(this.me.position);
      person.group.rotation.copy(this.me.group.rotation);
      this.me.dispose();
    }
    this.engine.scene.add(person.group);
    this.wearing = id;
    return person;
  }

  enter() {
    this.showCast(true);
    this.me.place(0, -55);
    this.me.group.rotation.y = this.yaw = 0;
    this.resetWorld();
    setGame({ screen: 'town' });
    this.engine.world.showScore('Saltwick', game().save.beaten >= RIVALS.length ? 'Champions' : 'Tide Cup', 'Next match soon');
    if (!game().save.metNell) callout('Saltwick', 'Find Nell, just ahead', 2.6);
  }
  exit() {
    this.showCast(false);
    this.release();
    setGame({ nearby: null });
  }
  /** The player and Nell, who stands by the rope, would be in the way of a match. */
  private showCast(visible: boolean) {
    this.me.group.visible = this.marker.visible = this.folk[0]!.person.group.visible = visible;
  }
  /** Brings the town in line with the save, for example after starting over. */
  resetWorld() {
    this.errands.cancel();
    this.lostBalls.forEach((b, i) => { b.visible = !game().save.balls.includes(i); });
  }
  focus() { return this.me.position; }

  update(dt: number, time: number) {
    if (isPaused()) this.release();
    if (game().save.outfit !== this.wearing) this.me = this.dress(game().save.outfit);
    if (!isPaused() && !game().callout && (this.untilTrophy -= dt) < 0) { // one at a time, and only when nothing else is on screen
      this.untilTrophy = 1;
      if (awardTrophy()) this.engine.audio.win();
    }
    this.walk(dt);
    for (const { person } of this.folk) person.animate(0, dt);
    this.locals.forEach((l) => this.stroll(l, dt));
    this.findBalls(time);
    this.errands.update(dt, time, this.me.position);
    this.showGoal(time);
    this.findNearby();
    this.moveCamera(dt);
    this.engine.audio.stroll(dt);
  }

  private walk(dt: number) {
    const keys = isPaused() ? { x: 0, y: 0 } : this.engine.input.direction();
    const x = keys.x + (this.stick?.x ?? 0);
    const y = keys.y + (this.stick?.y ?? 0);
    const length = Math.hypot(x, y);
    const push = Math.min(1, length);
    this.speed = lerp(this.speed, push * (game().save.boots ? 10.5 : 8.6), Math.min(1, dt * 9));
    const p = this.me.position;
    if (push > 0.08) {
      const fx = Math.sin(this.yaw);
      const fz = Math.cos(this.yaw);
      const dx = (-fz * x + fx * y) / length;
      const dz = (fx * x + fz * y) / length;
      const heading = Math.atan2(dx, dz);
      this.me.group.rotation.y += turnBetween(heading, this.me.group.rotation.y) * Math.min(1, dt * 12);
      p.x += dx * this.speed * dt;
      p.z += dz * this.speed * dt;
      const off = turnBetween(heading, this.yaw);
      if (!this.look && Math.abs(off) < 2.3) this.yaw += off * dt * 1.3;
    }
    this.engine.world.solid.resolve(p);
    this.me.animate(this.speed, dt);
  }

  private stroll(l: Local, dt: number) {
    const p = l.person.position;
    const to = l.route[l.heading];
    const distance = flatDistance(p, to);
    if (l.wait > 0 || flatDistance(p, this.me.position) < 2.6) {
      l.wait -= dt;
      l.person.animate(0, dt);
    } else if (distance < 0.5) {
      l.heading = l.heading ? 0 : 1;
      l.wait = random(1, 4);
    } else {
      p.x += ((to.x - p.x) / distance) * 1.7 * dt;
      p.z += ((to.z - p.z) / distance) * 1.7 * dt;
      const g = l.person.group;
      g.rotation.y += turnBetween(Math.atan2(to.x - p.x, to.z - p.z), g.rotation.y) * Math.min(1, dt * 6);
      l.person.animate(1.7, dt);
    }
  }

  private findBalls(time: number) {
    this.lostBalls.forEach((ball, i) => {
      if (!ball.visible) return;
      ball.rotation.y = time * 2;
      ball.position.y = 0.8 + Math.sin(time * 3 + i) * 0.15;
      if (flatDistance(ball.position, this.me.position) > 1.8) return;
      ball.visible = false;
      const balls = [...game().save.balls, i];
      const all = balls.length === LOST_BALLS.length;
      updateSave({ balls });
      this.engine.confetti.burst(ball.position.x, 1, ball.position.z, 16, 4);
      this.engine.pay(all ? ALL_BALLS_COINS : LOST_BALL_COINS);
      callout(all ? 'All found!' : 'Ball found', all ? `${ALL_BALLS_COINS} coins from the club` : `${balls.length} of ${LOST_BALLS.length}, ${LOST_BALL_COINS} coins`, 1.8);
    });
  }

  private showGoal(time: number) {
    const { save, goal } = game();
    const p = this.me.position;
    const nell = TOWNSFOLK[0]!;
    const rival = RIVALS[save.beaten];
    const next = this.errands.goal(p) ?? { title: !save.practised ? 'Talk to Nell by the ground' : rival ? `Beat the ${rival.name}` : 'Tide Cup champions', spot: nell, marker: true };
    const metres = Math.round(flatDistance(next.spot, p));
    const detail = ('detail' in next && next.detail) || `${next.spot === nell && save.practised ? 'See Nell, ' : ''}${metres} m away`;
    if (goal.title !== next.title || goal.detail !== detail) setGame({ goal: { title: next.title, detail } });
    // Values that change every frame skip React and go straight to CSS.
    document.documentElement.style.setProperty('--goal-turn', `${turnBetween(this.yaw, Math.atan2(next.spot.x - p.x, next.spot.z - p.z))}rad`);
    this.marker.visible = next.marker;
    this.marker.position.set(next.spot.x, 2.9 + Math.sin(time * 4) * 0.15, next.spot.z);
    this.marker.rotation.y = time * 2;
  }

  private findNearby() {
    let best = TALK_DISTANCE;
    this.near = null;
    if (!isPaused()) {
      const everyone = [...this.folk, ...this.locals.map(({ person }) => ({ person, data: null }))];
      for (const one of everyone) {
        const d = flatDistance(one.person.position, this.me.position);
        if (d < best) { best = d; this.near = one; }
      }
    }
    const nearby = this.near ? (this.near.data?.name.split(',')[0] ?? 'local') : null;
    if (game().nearby !== nearby) setGame({ nearby });
  }
  talk() {
    if (!this.near || isPaused()) return;
    const { person, data } = this.near;
    person.face(this.me.position.x, this.me.position.z);
    this.me.face(person.position.x, person.position.z);
    this.engine.audio.tap();
    if (data) talkTo(data, this.engine, this.errands);
    else say('Saltwick local', choose(TIPS));
  }

  private moveCamera(dt: number) {
    const p = this.me.position;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const flat = Math.cos(this.pitch);
    const rise = Math.sin(this.pitch);
    let wanted = this.engine.narrow ? 8.6 : 8;
    for (let d = 1.5; d < wanted; d += 0.5) { // stop short of any building behind the player
      if (1.6 + d * rise < 7 && this.engine.world.solid.blocksView(p.x - fx * d * flat, p.z - fz * d * flat)) { wanted = Math.max(1.6, d - 0.6); break; }
    }
    this.distance = lerp(this.distance, wanted, Math.min(1, dt * (wanted < this.distance ? 14 : 4)));
    const d = this.distance;
    this.engine.camera.position.set(p.x - fx * d * flat, 1.6 + d * rise, p.z - fz * d * flat);
    this.engine.camera.lookAt(p.x + fx * 2, 1.9, p.z + fz * 2);
  }

  private release() {
    this.look = null;
    if (!this.stick) return;
    this.stick = null;
    setGame({ stick: null });
  }
  pointerDown(e: PointerEvent) {
    if (isPaused()) return;
    if (e.pointerType !== 'mouse' && e.clientX < innerWidth / 2 && !this.stick) {
      this.stick = { id: e.pointerId, startX: e.clientX, startY: e.clientY, x: 0, y: 0 };
      this.drawKnob(0, 0);
      setGame({ stick: { x: e.clientX, y: e.clientY } });
    } else this.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
  pointerMove(e: PointerEvent) {
    if (this.stick?.id === e.pointerId) {
      const dx = e.clientX - this.stick.startX;
      const dy = e.clientY - this.stick.startY;
      const k = Math.min(1, STICK_RADIUS / (Math.hypot(dx, dy) || 1));
      this.stick.x = (dx * k) / STICK_RADIUS;
      this.stick.y = (-dy * k) / STICK_RADIUS;
      this.drawKnob(dx * k, dy * k);
    } else if (this.look?.id === e.pointerId) {
      this.yaw -= (e.clientX - this.look.x) * 0.006;
      this.pitch = clamp(this.pitch + (e.clientY - this.look.y) * 0.004, 0.08, 0.95);
      this.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    }
  }
  pointerUp(e: PointerEvent) {
    if (this.stick?.id === e.pointerId) { this.stick = null; setGame({ stick: null }); }
    if (this.look?.id === e.pointerId) this.look = null;
  }
  private drawKnob(x: number, y: number) {
    document.documentElement.style.setProperty('--knob', `${x}px ${y}px`);
  }
  keyDown(code: string) {
    if (code === 'Space' || code === 'KeyE') this.talk();
    else if (code === 'KeyM' && !game().dialog) setGame({ menuOpen: !game().menuOpen });
  }
}
