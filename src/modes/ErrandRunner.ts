import * as THREE from 'three';
import { ERRANDS, type ChaseErrand, type ErrandId, type RunErrand } from '@/content/errands';
import { TOWNSFOLK } from '@/content/town';
import { Batch } from '@/engine/Batch';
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
  private gull = new THREE.Group();
  private wings: THREE.Mesh[] = [];

  constructor(private engine: Engine) {
    this.gull.add(new Batch()
      .add('sphere', '#ffffff', [0, 0, 0], [0.24, 0.2, 0.42]).add('sphere', '#ffffff', [0, 0.24, 0.34], [0.16, 0.16, 0.17]).add('cone', '#ff9a3d', [0, 0.22, 0.58], [0.06, 0.22, 0.06], [Math.PI / 2, 0, 0])
      .add('sphere', '#1d2b30', [0.13, 0.28, 0.4], [0.03, 0.03, 0.03]).add('sphere', '#1d2b30', [-0.13, 0.28, 0.4], [0.03, 0.03, 0.03]).add('sphere', '#0a4a59', [0, 0.39, 0.3], [0.17, 0.09, 0.17]).build());
    for (const s of [-1, 1]) {
      const wing = new Batch().add('box', '#cfdcdc', [s * 0.42, 0, 0], [0.84, 0.05, 0.32]).build();
      wing.position.set(s * 0.12, 0.08, 0);
      this.wings.push(wing);
      this.gull.add(wing);
    }
    this.gull.scale.setScalar(1.5);
    this.gull.visible = false;
    engine.scene.add(this.gull);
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
      this.gull.visible = true;
      this.gull.position.set(first.x, 0.45, first.z);
      this.engine.audio.gull();
    }
  }
  cancel() {
    this.active = null;
    this.gull.visible = false;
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
    return { title: a.errand.title, spot: { x: this.gull.position.x, z: this.gull.position.z }, marker: true };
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
      this.fly(a, dt, time, player);
    }
  }

  private fly(a: Extract<Active, { type: 'chase' }>, dt: number, time: number, player: Spot) {
    const p = this.gull.position;
    const perch = a.errand.perches[a.perch]!;
    const distance = flatDistance(perch, p);
    if (distance > 0.3) {
      const move = Math.min(distance, 11 * dt) / distance;
      this.gull.rotation.y = Math.atan2(perch.x - p.x, perch.z - p.z);
      p.set(p.x + (perch.x - p.x) * move, 0.45 + Math.min(3.5, distance * 0.35), p.z + (perch.z - p.z) * move);
      this.wings.forEach((w, i) => { w.rotation.z = Math.sin(time * 18) * 0.7 * (i ? 1 : -1); });
      return;
    }
    p.y = 0.45;
    this.wings.forEach((w, i) => { w.rotation.z = i ? -1.2 : 1.2; });
    if (flatDistance(p, player) > 2.6) return;
    this.engine.audio.gull();
    if (++a.perch < a.errand.perches.length) return;
    a.returning = true;
    this.gull.visible = false;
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
