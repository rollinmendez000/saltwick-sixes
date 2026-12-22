import * as THREE from 'three';
import { Batch } from '@/engine/Batch';

export interface Creature {
  group: THREE.Group;
  speed: number;
  /** distance is how far it still has to go, or 0 when it has stopped. */
  pose(time: number, distance: number): void;
}

export function makeGull(): Creature {
  const group = new THREE.Group();
  group.add(new Batch()
    .add('sphere', '#ffffff', [0, 0, 0], [0.24, 0.2, 0.42]).add('sphere', '#ffffff', [0, 0.24, 0.34], [0.16, 0.16, 0.17]).add('cone', '#ff9a3d', [0, 0.22, 0.58], [0.06, 0.22, 0.06], [Math.PI / 2, 0, 0])
    .add('sphere', '#1d2b30', [0.13, 0.28, 0.4], [0.03, 0.03, 0.03]).add('sphere', '#1d2b30', [-0.13, 0.28, 0.4], [0.03, 0.03, 0.03]).add('sphere', '#0a4a59', [0, 0.39, 0.3], [0.17, 0.09, 0.17]).build());
  const wings = [-1, 1].map((s) => {
    const wing = new Batch().add('box', '#cfdcdc', [s * 0.42, 0, 0], [0.84, 0.05, 0.32]).build();
    wing.position.set(s * 0.12, 0.08, 0);
    group.add(wing);
    return wing;
  });
  group.scale.setScalar(1.5);
  group.visible = false;
  return {
    group, speed: 11,
    pose(time, distance) {
      group.position.y = 0.45 + Math.min(3.5, distance * 0.35);
      wings.forEach((w, i) => { w.rotation.z = (distance ? Math.sin(time * 18) * 0.7 : -1.2) * (i ? 1 : -1); });
    },
  };
}

export function makeDog(): Creature {
  const group = new THREE.Group();
  const [coat, patch] = ['#e8c08a', '#8a5a3a'];
  group.add(new Batch()
    .add('sphere', coat, [0, 0.52, 0], [0.24, 0.24, 0.46]).add('sphere', patch, [0.08, 0.6, -0.16], [0.18, 0.18, 0.24]).add('sphere', coat, [0, 0.86, 0.46], [0.22, 0.21, 0.22])
    .add('sphere', coat, [0, 0.79, 0.67], [0.11, 0.09, 0.13]).add('sphere', '#1d2b30', [0, 0.83, 0.79], [0.04, 0.035, 0.03]).add('sphere', '#1d2b30', [0.09, 0.92, 0.64], [0.03, 0.035, 0.03]).add('sphere', '#1d2b30', [-0.09, 0.92, 0.64], [0.03, 0.035, 0.03])
    .add('sphere', patch, [0.21, 0.86, 0.42], [0.06, 0.17, 0.1]).add('sphere', patch, [-0.21, 0.86, 0.42], [0.06, 0.17, 0.1]).add('cylinder', '#ff6246', [0, 0.7, 0.34], [0.17, 0.06, 0.17], [0.7, 0, 0])
    .add('cylinder', '#c99a6b', [0, 0.77, 0.78], [0.025, 0.5, 0.025], [0, 0, Math.PI / 2]).add('box', '#3fb4a6', [0.27, 0.77, 0.78], [0.12, 0.07, 0.05]).build()); // the paintbrush
  const part = (x: number, y: number, z: number, build: (b: Batch) => Batch) => {
    const mesh = build(new Batch()).build();
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  const legs = [[0.13, 0.28], [-0.13, 0.28], [0.13, -0.28], [-0.13, -0.28]].map(([x, z]) => part(x!, 0.42, z!, (b) => b.add('cylinder', coat, [0, -0.2, 0], [0.06, 0.42, 0.06])));
  const tail = part(0, 0.62, -0.42, (b) => b.add('cylinder', patch, [0, 0.17, -0.07], [0.045, 0.38, 0.045], [-0.4, 0, 0]));
  group.scale.setScalar(1.25);
  group.visible = false;
  return {
    group, speed: 10,
    pose(time, distance) {
      group.position.y = distance ? Math.abs(Math.sin(time * 14)) * 0.14 : 0;
      legs.forEach((l, i) => { l.rotation.x = distance ? Math.sin(time * 14 + (i > 1 ? Math.PI : 0)) * 0.8 : 0; });
      tail.rotation.z = Math.sin(time * 16) * 0.6;
    },
  };
}
