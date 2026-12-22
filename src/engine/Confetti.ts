import * as THREE from 'three';
import { choose, prefersCalm, random } from './math';

const COUNT = 160;
const COLOURS = ['#ff6246', '#ffd84d', '#9fe3cf', '#ffffff', '#ff9fb6'].map((c) => new THREE.Color(c));

export class Confetti {
  readonly mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), COUNT);
  private bits = Array.from({ length: COUNT }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0 }));
  private next = 0;
  private dummy = new THREE.Object3D();

  constructor() {
    this.mesh.frustumCulled = false;
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < COUNT; i++) {
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, COLOURS[0]!);
    }
  }

  burst(x: number, y: number, z: number, amount = 40, speed = 6) {
    for (let i = 0; i < (prefersCalm ? 8 : amount); i++) {
      const bit = this.bits[this.next]!;
      bit.p.set(x, y, z);
      bit.v.set(random(-speed, speed), random(speed * 0.4, speed * 1.5), random(-speed, speed));
      bit.life = random(1, 2);
      this.mesh.setColorAt(this.next, choose(COLOURS));
      this.next = (this.next + 1) % COUNT;
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number) {
    let changed = false;
    this.bits.forEach((bit, i) => {
      if (bit.life <= 0) return;
      changed = true;
      bit.life -= dt;
      bit.v.y -= 7 * dt;
      bit.p.addScaledVector(bit.v, dt);
      bit.p.y = Math.max(0.1, bit.p.y);
      this.dummy.position.copy(bit.p);
      this.dummy.rotation.set(bit.life * 7, bit.life * 5, i);
      this.dummy.scale.setScalar(Math.max(0, Math.min(1, bit.life * 2)));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    });
    if (changed) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
