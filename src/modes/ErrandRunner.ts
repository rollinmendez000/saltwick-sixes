import * as THREE from 'three';
import { makeDog, makeGull, type Creature } from '@/world/creatures';
import { ERRANDS, type ChaseErrand, type ErrandId, type RunErrand } from '@/content/errands';
import { TOWNSFOLK } from '@/content/town';
import type { Engine } from '@/engine/Engine';
import { flatDistance } from '@/engine/math';
import type { Spot } from '@/rules/types';
import { game, say, updateSave } from '@/state/store';

type Active =
  | { type: 'run'; id: ErrandId; errand: RunErrand; reward: number; left: Spot[]; seconds: number }
  | { type: 'chase'; id: ErrandId; errand: ChaseErrand; reward: number; perch: number; returning: boolean };

/** Runs whichever errand is in progress. The errands themselves are data in content/errands.ts. */
export class ErrandRunner {
  private active: Active | null = null;
  private beacons: THREE.Mesh[] = [];
  private beaconMaterial = new THREE.MeshBasicMaterial({ color: '#ffd84d', transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });
  private creatures: Record<ChaseErrand['creature'], Creature>;

  constructor(private engine: Engine) {
    this.creatures = { gull: makeGull(), dog: makeDog() };
    for (const c of Object.values(this.creatures)) engine.scene.add(c.group);
  }

  get busy() { return this.active !== null; }

  start(id: ErrandId) {
    const errand = ERRANDS[id];
    const reward = game().save.errands.includes(id) ? errand.repeatReward : errand.reward;
    if (errand.type === 'run') {
      this.active = { type: 'run', id, errand, reward, left: [...errand.points], seconds: errand.seconds };
      this.drawBeacons();
    } else {
      this.active = { type: 'chase', id, errand, reward, perch: 0, returning: false };
      const first = errand.perches[0]!;
      const { group } = this.creatures[errand.creature];
      group.visible = true;
      group.position.set(first.x, 0, first.z);
      this.call(errand);
    }
  }
  cancel() {
    this.active = null;
    for (const c of Object.values(this.creatures)) c.group.visible = false;
    this.drawBeacons();
  }

  /** What the goal card should say, or null when no errand is running. */
  goal(from: Spot): { title: string; detail?: string; spot: Spot; marker: boolean } | null {
    const a = this.active;
    if (!a) return null;
    if (a.type === 'run') {
      const spot = a.errand.inOrder ? a.left[0]! : a.left.reduce((best, p) => (flatDistance(p, from) < flatDistance(best, from) ? p : best));
      return { title: a.errand.title, detail: `${Math.ceil(a.seconds)} seconds, ${a.left.length} to go`, spot, marker: false };
    }
    if (a.returning) return { title: a.errand.returnTitle, spot: this.giver(a.id), marker: true };
    return { title: a.errand.title, spot: this.creatures[a.errand.creature].group.position, marker: true };
  }

  update(dt: number, time: number, player: Spot) {
    const a = this.active;
    if (!a) return;
    if (a.type === 'run') {
      a.seconds -= dt;
      if (a.seconds <= 0) {
        this.cancel();
        this.engine.audio.lose();
        return say(this.giver(a.id).name, 'So close! Out of time. Come and see me for another go.');
      }
      const reached = (a.errand.inOrder ? a.left.slice(0, 1) : a.left).find((p) => flatDistance(p, player) < 2.6);
      if (!reached) return;
      this.engine.audio.coin();
      this.engine.confetti.burst(reached.x, 1.5, reached.z, 14, 4);
      a.left = a.left.filter((p) => p !== reached);
      this.drawBeacons();
      if (!a.left.length) this.finish(a);
    } else if (a.returning) {
      if (flatDistance(this.giver(a.id), player) < 4) this.finish(a);
    } else {
      this.flee(a, dt, time, player);
    }
  }

  private call({ creature }: ChaseErrand) { if (creature === 'gull') this.engine.audio.gull(); else this.engine.audio.bark(); }

  private flee(a: Extract<Active, { type: 'chase' }>, dt: number, time: number, player: Spot) {
    const { group, speed, pose } = this.creatures[a.errand.creature];
    const p = group.position;
    const perch = a.errand.perches[a.perch]!;
    const distance = flatDistance(perch, p);
    const moving = distance > 0.3;
    if (moving) {
      const move = Math.min(distance, speed * dt) / distance;
      group.rotation.y = Math.atan2(perch.x - p.x, perch.z - p.z);
      p.x += (perch.x - p.x) * move;
      p.z += (perch.z - p.z) * move;
    }
    pose(time, moving ? distance : 0);
    if (moving || flatDistance(p, player) > 2.6) return;
    this.call(a.errand);
    if (++a.perch < a.errand.perches.length) return;
    a.returning = true;
    group.visible = false;
    this.engine.confetti.burst(p.x, 1, p.z, 20, 4);
    this.engine.audio.coin();
  }

  private finish(a: Active) {
    const giver = this.giver(a.id);
    this.cancel();
    const { save } = game();
    if (!save.errands.includes(a.id)) updateSave({ errands: [...save.errands, a.id] });
    this.engine.pay(a.reward);
    this.engine.audio.win();
    say(giver.name, `${a.errand.done} Here’s ${a.reward} coins.`);
  }
  private giver(id: ErrandId) { return TOWNSFOLK.find((t) => t.id === ERRANDS[id].giver)!; }
  private drawBeacons() {
    for (const b of this.beacons) { b.removeFromParent(); b.geometry.dispose(); }
    const a = this.active;
    const points = a?.type === 'run' ? (a.errand.inOrder ? a.left.slice(0, 1) : a.left) : [];
    this.beacons = points.map((p) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 9, 20, 1, true), this.beaconMaterial);
      mesh.position.set(p.x, 4.5, p.z);
      this.engine.scene.add(mesh);
      return mesh;
    });
  }
}
