import * as THREE from 'three';
import { Batch } from '@/engine/Batch';
import { choose, lerp, random } from '@/engine/math';

export interface PersonLook {
  shirt?: string; trim?: string; legs?: string; skin?: string; hair?: string; longHair?: boolean;
  hat?: 'cap' | 'straw' | 'helmet'; cap?: string; apron?: string; gloves?: string; pads?: boolean; scale?: number;
}
export const PASTELS = ['#ffb7a1', '#ffe3a0', '#bfe8d2', '#a9d9e8', '#d9c8ee', '#fff3e2', '#ffcfd8'];
const SKIN = ['#f2c49b', '#d99a6c', '#a86b45', '#7d4e33', '#eab38a'];
const HAIR = ['#3a2a22', '#6b4226', '#c98a3d', '#22222a', '#a34a2a'];

export class Person {
  readonly group = new THREE.Group();
  readonly leftArm: THREE.Mesh;
  readonly rightArm: THREE.Mesh;
  private leftLeg: THREE.Mesh;
  private rightLeg: THREE.Mesh;
  private stride = random(0, 6);

  constructor(look: PersonLook = {}) {
    const { shirt = choose(PASTELS), trim = '#ffffff', legs = '#fff8ec', skin = choose(SKIN), hair = choose(HAIR), cap = shirt } = look;
    const body = new Batch()
      .add('cylinder', shirt, [0, 1.05, 0], [0.27, 0.56, 0.21])
      .add('sphere', shirt, [0, 1.31, 0], [0.285, 0.17, 0.22])
      .add('cylinder', trim, [0, 1.06, 0], [0.278, 0.12, 0.218])
      .add('cylinder', legs, [0, 0.76, 0], [0.26, 0.16, 0.2])
      .add('cylinder', skin, [0, 1.44, 0], [0.09, 0.14, 0.09])
      .add('sphere', skin, [0, 1.71, 0], [0.28, 0.29, 0.27])
      .add('sphere', skin, [0, 1.68, 0.27], [0.05, 0.05, 0.05])
      .add('box', '#b4524a', [0, 1.6, 0.25], [0.11, 0.022, 0.03]);
    for (const s of [-1, 1]) {
      body.add('sphere', '#1d2b30', [s * 0.1, 1.74, 0.245], [0.036, 0.05, 0.03]);
      body.add('sphere', skin, [s * 0.28, 1.7, 0], [0.05, 0.07, 0.05]);
    }
    if (look.hat === 'cap') {
      body.add('sphere', cap, [0, 1.83, -0.01], [0.295, 0.19, 0.285]).add('box', cap, [0, 1.83, 0.3], [0.34, 0.04, 0.26]);
    } else if (look.hat === 'straw') {
      body.add('cylinder', '#f0cf7a', [0, 1.88, 0], [0.5, 0.04, 0.5]).add('cylinder', '#f0cf7a', [0, 1.98, 0], [0.27, 0.2, 0.27]).add('cylinder', '#c43c22', [0, 1.92, 0], [0.28, 0.06, 0.28]);
    } else if (look.hat === 'helmet') {
      body.add('sphere', cap, [0, 1.8, -0.01], [0.33, 0.27, 0.32]).add('box', cap, [0, 1.8, 0.33], [0.36, 0.04, 0.2]);
      for (const y of [1.62, 1.69]) body.add('box', '#dfe7e6', [0, y, 0.345], [0.34, 0.03, 0.04]);
    } else {
      body.add('sphere', hair, [0, 1.82, -0.05], [0.3, 0.22, 0.28]);
    }
    if (look.longHair) body.add('sphere', hair, [0, 1.62, -0.17], [0.27, 0.32, 0.17]);
    if (look.apron) body.add('box', look.apron, [0, 1, 0.2], [0.36, 0.6, 0.05]);
    this.group.add(body.build());

    const limb = (x: number, y: number, build: (b: Batch) => void) => {
      const batch = new Batch();
      build(batch);
      const mesh = batch.build();
      mesh.position.set(x, y, 0);
      this.group.add(mesh);
      return mesh;
    };
    const arm = (b: Batch) => b
      .add('cylinder', shirt, [0, -0.13, 0], [0.09, 0.28, 0.09])
      .add('cylinder', look.gloves ? shirt : skin, [0, -0.37, 0], [0.065, 0.26, 0.065])
      .add('sphere', look.gloves ?? skin, [0, -0.52, 0], [0.09, 0.09, 0.09]);
    const leg = (b: Batch) => {
      b.add('cylinder', legs, [0, -0.32, 0], [0.11, 0.64, 0.11]).add('box', '#ffffff', [0, -0.66, 0.05], [0.18, 0.12, 0.32]);
      if (look.pads) b.add('box', '#ffffff', [0, -0.32, 0.1], [0.23, 0.6, 0.1]);
    };
    this.leftArm = limb(0.35, 1.3, arm);
    this.rightArm = limb(-0.35, 1.3, arm);
    this.leftLeg = limb(0.13, 0.74, leg);
    this.rightLeg = limb(-0.13, 0.74, leg);
    this.group.scale.setScalar(1.12 * (look.scale ?? 1));
  }

  get position() { return this.group.position; }
  place(x: number, z: number) { this.group.position.set(x, 0, z); return this; }
  face(x: number, z: number) { this.group.rotation.y = Math.atan2(x - this.position.x, z - this.position.z); }
  /** Moves arms and legs to suit a walking speed. 0 stands still. */
  animate(speed: number, dt: number) {
    this.stride += dt * (4 + speed * 1.7);
    const swing = Math.sin(this.stride) * (speed > 0.2 ? Math.min(0.95, 0.3 + speed * 0.1) : 0);
    const ease = Math.min(1, dt * 14);
    const turn = (m: THREE.Mesh, x: number, z = 0) => { m.rotation.x = lerp(m.rotation.x, x, ease); m.rotation.z = lerp(m.rotation.z, z, ease); };
    turn(this.leftLeg, swing);
    turn(this.rightLeg, -swing);
    turn(this.leftArm, -swing, 0.1);
    turn(this.rightArm, swing, -0.1);
  }
  raiseArms(angle: number) { this.leftArm.rotation.x = this.rightArm.rotation.x = angle; }
  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  }
}
