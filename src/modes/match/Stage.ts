import * as THREE from 'three';
import { FIELDS, type Kit } from '@/content/rivals';
import { Batch } from '@/engine/Batch';
import { clamp, lerp, random } from '@/engine/math';
import { STUMPS_Z } from '@/rules/pitch';
import type { PathPoint } from '@/rules/fielding';
import type { Spot, Vec3 } from '@/rules/types';
import { Person } from '@/world/Person';

export const BOWLER = 8;
export const KEEPER = 9;
const TRAIL = 30;

function makeBat(colour: string) {
  const bat = new THREE.Group();
  bat.add(new Batch().add('cylinder', '#0a4a59', [0, -0.12, 0], [0.035, 0.34, 0.035]).add('box', colour, [0, -0.6, 0], [0.06, 0.66, 0.17]).add('box', '#ff6246', [0, -0.42, 0], [0.065, 0.1, 0.172]).build());
  bat.position.set(0, 1.02, 0.42);
  return bat;
}
function makeRing(inner: number, outer: number, colour: string) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 40), new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false, fog: false }));
  ring.renderOrder = 5;
  ring.visible = false;
  return ring;
}

/** The people and props of a match. It draws what it is told and knows no rules. */
export class Stage {
  fielders: Person[] = [];
  striker!: Person;
  runner!: Person;
  readonly ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), new THREE.MeshLambertMaterial({ color: '#d3322a', emissive: '#5a0f0a' }));
  readonly bounceSpot = makeRing(0.2, 0.36, '#ff6246');
  private umpire!: Person;
  private bat!: THREE.Group;
  private closing = makeRing(0.36, 0.43, '#ffffff');
  private target = makeRing(0.29, 0.36, '#ffd84d');
  private trail = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 3), 3)), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 }));
  private stumps: THREE.Group[] = [];
  private flying: { part: THREE.Object3D; speed: number; spin: number }[] = [];
  private setting: readonly Spot[] = FIELDS[0]!.spots;

  constructor(private scene: THREE.Scene) {
    this.ball.castShadow = true;
    this.bounceSpot.rotation.x = -Math.PI / 2;
    this.trail.frustumCulled = false;
    scene.add(this.ball, this.bounceSpot, this.closing, this.target, this.trail);
    for (const z of [-STUMPS_Z, STUMPS_Z]) {
      const set = new THREE.Group();
      for (const x of [-0.13, 0, 0.13]) {
        const stump = new Batch().add('cylinder', '#ffe9b0', [0, 0.38, 0], [0.035, 0.76, 0.035]).build();
        stump.position.x = x;
        set.add(stump);
      }
      set.add(new Batch().add('box', '#ff6246', [0, 0.78, 0], [0.34, 0.05, 0.05]).build());
      set.position.z = z;
      scene.add(set);
      this.stumps.push(set);
    }
    this.clearBall();
  }

  cast(fieldKit: Kit, batKit: Kit, batColour: string) {
    this.dismiss();
    this.fielders = Array.from({ length: 10 }, () => new Person({ ...fieldKit, hat: 'cap' }));
    this.umpire = new Person({ shirt: '#ffffff', trim: '#2b3a40', legs: '#2b3a40', hat: 'straw' }).place(-1.9, -11.5);
    this.striker = new Person({ ...batKit, hat: 'helmet', pads: true, gloves: '#ffffff' });
    this.runner = new Person({ ...batKit, hat: 'helmet', pads: true, gloves: '#ffffff' });
    this.bat = makeBat(batColour);
    this.striker.group.add(this.bat);
    this.runner.group.add(makeBat('#efd9a6'));
    for (const p of this.everyone()) this.scene.add(p.group);
  }
  private everyone() { return this.fielders.length ? [...this.fielders, this.umpire, this.striker, this.runner] : []; }
  dismiss() {
    for (const p of this.everyone()) p.dispose();
    this.fielders = [];
    this.clearBall();
    this.resetStumps();
  }

  setField(spots: readonly Spot[]) {
    this.setting = spots;
    this.fielders.slice(0, BOWLER).forEach((p, i) => p.place(spots[i]!.x, spots[i]!.z).face(0, 8));
  }
  get field() { return this.setting; }

  /** Puts everyone back for the next ball. */
  takeGuard(hideKeeper: boolean) {
    this.fielders.forEach((p, i) => {
      const spot = i < BOWLER ? this.setting[i]! : i === BOWLER ? { x: 0.75, z: -16 } : { x: 0.5, z: 15.5 };
      p.place(spot.x, spot.z).face(0, 8);
      if (i === BOWLER) p.group.rotation.y = 0;
      p.group.visible = !(i === KEEPER && hideKeeper); // the batting camera stands where the keeper does
    });
    this.striker.place(-0.8, 7.7).group.rotation.y = Math.PI / 2;
    this.runner.place(-1.5, -8.6).group.rotation.y = 0.2;
    this.bat.rotation.z = -0.35;
    this.clearBall();
    this.resetStumps();
  }
  /** For replays: everyone back to where they stood when the ball was hit. */
  rewind(from: readonly Spot[]) {
    this.fielders.forEach((p, i) => p.place(from[i]!.x, from[i]!.z).group.visible = true);
    this.striker.place(-0.8, 7.7).group.rotation.y = Math.PI / 2;
    this.runner.place(-1.5, -8.6).group.rotation.y = 0.2;
    this.resetStumps();
  }
  spots(): Spot[] { return this.fielders.map((p) => ({ x: p.position.x, z: p.position.z })); }
  clearBall() { for (const o of [this.ball, this.bounceSpot, this.closing, this.target, this.trail]) o.visible = false; }

  idle(dt: number, except?: Person) { for (const p of this.everyone()) if (p !== except) p.animate(0, dt); }
  /** progress runs from 0 to 1 over the run-up. */
  runUp(progress: number, dt: number) {
    const bowler = this.fielders[BOWLER]!;
    bowler.position.z = lerp(-16, -9, progress);
    bowler.animate(6, dt);
    if (progress > 0.75) bowler.rightArm.rotation.x = -lerp(0, 5.4, (progress - 0.75) * 4);
  }
  showTiming(at: Vec3, secondsLeft: number, camera: THREE.Camera) {
    for (const ring of [this.closing, this.target]) {
      ring.visible = secondsLeft > -0.05;
      ring.position.set(at.x, at.y, at.z);
      ring.quaternion.copy(camera.quaternion);
    }
    this.closing.scale.setScalar(1 + Math.max(0, secondsLeft) * 4.2);
  }
  hideTiming() { this.closing.visible = this.target.visible = false; }
  shuffleTo(ballX: number, dt: number) {
    this.striker.position.x = lerp(this.striker.position.x, clamp(ballX - 0.78, -1.5, -0.35), Math.min(1, dt * 5));
  }
  backlift(dt: number) { this.bat.rotation.z = lerp(this.bat.rotation.z, -1.9, Math.min(1, dt * 6)); }
  swingBat(seconds: number) { this.bat.rotation.z = lerp(this.bat.rotation.z, seconds > 0.7 ? -0.3 : lerp(-1.9, 2.3, clamp(seconds / 0.2, 0, 1)), 0.6); }
  holdBat() { this.striker.raiseArms(-0.95); }

  drawTrail(path: PathPoint[], step: number) {
    const a = this.trail.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < TRAIL; i++) {
      const p = path[Math.max(0, step - TRAIL + 1 + i)]!;
      a.setXYZ(i, p.x, p.y, p.z);
    }
    a.needsUpdate = true;
    this.trail.visible = true;
  }
  hideTrail() { this.trail.visible = false; }

  /** progress counts lengths of the pitch run so far. */
  runBetween(progress: number, moving: boolean, dt: number) {
    const leg = progress % 2;
    const along = leg > 1 ? 2 - leg : leg;
    const back = leg > 1;
    const speed = moving ? 6 : 0;
    this.striker.place(-1.2, lerp(7.7, -8, along)).group.rotation.y = back ? 0 : Math.PI;
    this.runner.place(-1.9, lerp(-8, 7.7, along)).group.rotation.y = back ? Math.PI : 0;
    this.striker.animate(speed, dt);
    this.runner.animate(speed, dt);
  }

  /** end 0 is the bowler's, end 1 is the batter's. */
  knockStumps(end: 0 | 1) { this.flying = this.stumps[end]!.children.map((part, i) => ({ part, speed: random(2, 5), spin: (i - 1) * 2 })); }
  resetStumps() {
    this.flying = [];
    for (const set of this.stumps) for (const p of set.children) { p.rotation.set(0, 0, 0); p.position.y = p.position.z = 0; }
  }
  update(dt: number) {
    for (const f of this.flying) {
      if (f.speed <= 0) continue;
      f.part.position.z += f.speed * dt;
      f.part.position.y = Math.max(0, f.part.position.y + (f.speed - 2) * dt);
      f.part.rotation.x += f.speed * dt;
      f.part.rotation.z += f.spin * dt;
      f.speed -= dt * 4;
    }
  }
}
