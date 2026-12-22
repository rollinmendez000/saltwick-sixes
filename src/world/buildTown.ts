import * as THREE from 'three';
import { Batch } from '@/engine/Batch';
import { choose, random } from '@/engine/math';
import type { Colliders } from './Colliders';
import { PASTELS } from './Person';

const ROOFS = ['#e2573d', '#c9503f', '#3d7f8c', '#e8794f'];
const DEEP = '#0a4a59';
interface HouseOptions { width?: number; height?: number; wall?: string; shop?: { name: string; colour: string } }

/** Builds everything that never moves into one mesh, and registers what you can bump into. */
export function buildTown(scene: THREE.Scene, solid: Colliders) {
  const b = new Batch();
  const lamps: { x: number; z: number }[] = [];

  const sign = (text: string, colour: string, x: number, y: number, z: number, turn: number, width: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 112;
    const c = canvas.getContext('2d')!;
    c.fillStyle = colour;
    c.fillRect(0, 0, 512, 112);
    c.strokeStyle = c.fillStyle = '#ffffff';
    c.lineWidth = 6;
    c.strokeRect(9, 9, 494, 94);
    c.font = '700 60px Fredoka, Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 256, 60, 470);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width * 0.22), new THREE.MeshBasicMaterial({ map }));
    mesh.position.set(x, y, z);
    mesh.rotation.y = turn;
    scene.add(mesh);
  };

  const house = (x: number, z: number, { width: w = random(8.5, 10.5), height: h = choose([5.4, 7.6, 8.2]), wall = choose(PASTELS), shop }: HouseOptions = {}) => {
    const front = 4;
    b.at(x, z)
      .add('box', wall, [0, h / 2, 0], [w, h, 8])
      .add('box', '#e9ded0', [0, 0.3, 0], [w + 0.25, 0.6, 8.25])
      .add('roof', choose(ROOFS), [0, h, 0], [9, 2.7, w + 0.9], [0, Math.PI / 2, 0])
      .add('box', '#b8705a', [w * 0.28, h + 2.2, -1], [0.9, 2.2, 0.9])
      .add('box', '#ffffff', [0, 1.25, front], [1.75, 2.7, 0.14])
      .add('box', choose(['#0a6c7a', '#c43c22', '#2f7d5b', '#6b4a8c']), [0, 1.15, front + 0.08], [1.35, 2.3, 0.14])
      .add('sphere', '#ffd84d', [0.45, 1.15, front + 0.2], [0.08, 0.08, 0.08]);
    for (let y = shop ? 5.6 : 2; y < h - 1; y += 2.9) {
      for (const wx of [-w * 0.31, 0, w * 0.31]) {
        if (wx === 0 && y < 3) continue; // the door is here
        b.add('box', '#ffffff', [wx, y, front], [1.5, 1.6, 0.14]).add('box', '#5aa9b8', [wx, y, front + 0.06], [1.2, 1.3, 0.1]).add('box', '#ffffff', [wx, y, front + 0.12], [0.09, 1.3, 0.06]);
        if (shop) continue;
        b.add('box', '#d98a5b', [wx, y - 0.92, front + 0.22], [1.5, 0.25, 0.4]);
        for (const f of [-0.45, 0, 0.45]) b.add('rock', choose(['#ff6246', '#ffd84d', '#ff9fb6']), [wx + f, y - 0.68, front + 0.24], [0.2, 0.2, 0.2]);
      }
    }
    if (shop) {
      for (const s of [-1, 1]) b.add('box', '#ffffff', [s * w * 0.31, 1.6, front], [2.5, 2, 0.14]).add('box', '#bdeaf0', [s * w * 0.31, 1.6, front + 0.06], [2.2, 1.7, 0.1]);
      for (let i = 0; i < 8; i++) b.add('box', i % 2 ? '#ffffff' : shop.colour, [-w / 2 + w / 16 + (i * w) / 8, 3.05, front + 0.75], [w / 8, 0.14, 1.7], [0.42, 0, 0]);
      sign(shop.name, shop.colour, x, 4.05, z + front + 0.17, 0, w * 0.6);
    }
    solid.add(x, z, w + 0.8, 8.8);
  };

  const tree = (x: number, z: number, s = 1) => {
    const leaf = choose(['#4c9a52', '#5aab58', '#3d8c58']);
    b.at(x, z, random(0, 6))
      .add('cylinder', '#9a6b4a', [0, 1.2 * s, 0], [0.22 * s, 2.4 * s, 0.22 * s])
      .add('rock', leaf, [0, 3.2 * s, 0], [1.6 * s, 1.5 * s, 1.6 * s])
      .add('rock', leaf, [0.8 * s, 2.7 * s, 0.4 * s], [s, 0.9 * s, s])
      .add('rock', leaf, [-0.7 * s, 2.8 * s, -0.5 * s], [1.1 * s, s, 1.1 * s]);
    if (Math.abs(x) < 75 && z > -109) solid.add(x, z, 0.8, 0.8);
  };
  const lamp = (x: number, z: number) => {
    b.at(x, z).add('cylinder', DEEP, [0, 1.9, 0], [0.09, 3.8, 0.09]).add('cylinder', DEEP, [0, 0.15, 0], [0.24, 0.3, 0.24]).add('sphere', '#fff2b8', [0, 3.95, 0], [0.32, 0.36, 0.32]);
    solid.add(x, z, 0.4, 0.4);
    lamps.push({ x, z });
  };

  // Streets
  house(-46, -70, { width: 10.5, height: 7.6, wall: '#ffe3a0', shop: { name: 'Bakery', colour: '#d9604a' } });
  house(32, -70, { width: 10.5, height: 7.6, wall: '#bfe8d2', shop: { name: 'Bat shop', colour: '#0a6c7a' } });
  house(-46, -100, { width: 10.5, height: 7.6, wall: '#ffcfd8', shop: { name: 'Tea room', colour: '#8a4b9e' } });
  house(59, -70, { width: 10.5, height: 7.6, wall: '#d9c8ee', shop: { name: 'Outfitter', colour: '#5b4a8c' } });
  for (const x of [-60, -32, 46]) house(x, -70);
  for (const x of [-59, -32, -18, -5, 9, 33, 47, 60]) house(x, -100);

  // Clock tower
  b.at(0, -80)
    .add('box', '#f7efe0', [0, 6, 0], [4.6, 12, 4.6]).add('box', '#e2573d', [0, 0.5, 0], [5.3, 1, 5.3]).add('box', '#ffffff', [0, 12.2, 0], [5.2, 0.5, 5.2])
    .add('box', '#ffb7a1', [0, 13.8, 0], [4, 2.8, 4]).add('cone', '#3d7f8c', [0, 17.3, 0], [3.5, 4.4, 3.5]).add('sphere', '#ffd84d', [0, 19.7, 0], [0.35, 0.35, 0.35]);
  for (let i = 0; i < 4; i++) {
    b.at(0, -80, (i * Math.PI) / 2)
      .add('cylinder', '#ffffff', [0, 9.4, 2.32], [1.5, 0.2, 1.5], [Math.PI / 2, 0, 0]).add('box', DEEP, [0, 9.8, 2.46], [0.14, 1, 0.05])
      .add('box', DEEP, [0.3, 9.4, 2.46], [0.7, 0.14, 0.05]).add('box', '#0a6c7a', [0, 1.9, 2.34], [1.5, 2.6, 0.1]);
  }
  solid.add(0, -80, 5.6, 5.6);

  // Market stalls
  for (const [x, z, colour] of [[-11, -72, '#ff6246'], [11, -73, '#2f9e77'], [-11, -82, '#f0b429']] as const) {
    b.at(x, z);
    for (const px of [-1.6, 1.6]) for (const pz of [-1, 1]) b.add('cylinder', '#8a6242', [px, 1.2, pz], [0.07, 2.4, 0.07]);
    b.add('box', '#c99a6b', [0, 0.9, 0], [3.6, 0.25, 2.2]);
    for (let i = 0; i < 6; i++) b.add('box', i % 2 ? '#ffffff' : colour, [-1.65 + i * 0.66, 2.5, 0], [0.66, 0.12, 2.9], [0.12, 0, 0]);
    for (let i = 0; i < 12; i++) b.add('sphere', choose(['#ff6246', '#ffd84d', '#8fcf5a', '#ff9a3d']), [-1.4 + (i % 6) * 0.56, 1.17, i < 6 ? -0.4 : 0.4], [0.21, 0.21, 0.21]);
    solid.add(x, z, 4, 2.6);
  }

  // Club house
  b.at(-55, 2, Math.PI / 2).add('box', '#fff8ec', [0, 2.4, -1], [17, 4.8, 6]).add('roof', '#0a6c7a', [0, 4.8, -0.4], [9.5, 2.8, 18.5], [0, Math.PI / 2, 0]).add('box', '#c99a6b', [0, 0.3, 3.1], [17, 0.6, 3]).add('box', '#c43c22', [0, 1.8, 2.03], [1.7, 2.7, 0.12]);
  for (let i = -4; i <= 4; i++) b.add('cylinder', '#ffffff', [i * 2, 2.7, 4.3], [0.13, 4.3, 0.13]);
  for (const x of [-5.5, -2.6, 2.6, 5.5]) b.add('box', '#5aa9b8', [x, 2.4, 2.03], [1.9, 1.7, 0.1]);
  solid.add(-55, 2, 9.6, 18);
  sign('Saltwick Cricket Club', '#ff6246', -50.2, 5.1, 2, Math.PI / 2, 7);

  // Beach huts
  for (let i = 0; i < 8; i++) {
    const x = -58 + i * 5.5;
    const colour = ['#ff6246', '#0a6c7a', '#f0b429', '#d977a0'][i % 4]!;
    b.at(x, 59.5, Math.PI);
    for (let k = 0; k < 6; k++) b.add('box', k % 2 ? '#ffffff' : colour, [-1.5 + k * 0.6, 1.4, 0], [0.6, 2.8, 3]);
    b.add('roof', '#ffffff', [0, 2.8, 0], [4, 1.3, 3.5]).add('box', '#f5fffb', [0, 1.1, 1.52], [1.1, 2, 0.08]);
    solid.add(x, 59.5, 3.8, 3.4);
  }

  // Pier and lighthouse
  b.at(24, 0);
  for (let i = 0; i < 54; i++) b.add('box', i % 2 ? '#c99a6b' : '#bd8d60', [0, 0.12, 54 + i * 0.9], [6, 0.18, 0.82]);
  for (let z = 56; z < 103; z += 5.6) for (const s of [-3, 3]) b.add('cylinder', '#8a6242', [s, -0.3, z], [0.16, 3, 0.16]).add('box', '#fff8ec', [s, 1.05, z + 2.8], [0.1, 0.12, 5.6]);
  b.at(24, 111).add('cylinder', '#a9b3b0', [0, -0.6, 0], [10, 1.6, 10]);
  [3.2, 2.9, 2.6, 2.35].forEach((r, i) => b.add('cylinder', i % 2 ? '#ff6246' : '#ffffff', [0, 1.6 + i * 2.9 + 0.4, 0], [r, 2.95, r]));
  b.add('cylinder', DEEP, [0, 12.4, 0], [3.1, 0.35, 3.1]).add('cylinder', '#fff2b8', [0, 13.6, 0], [1.5, 2.1, 1.5]).add('cone', DEEP, [0, 15.6, 0], [2.1, 2, 2.1]);
  solid.add(24, 111, 6, 6);

  // Boats
  for (const [x, z, colour, turn] of [[14, 78, '#ff6246', 0.4], [37, 82, '#0a6c7a', -0.5], [-14, 84, '#f0b429', 1.2], [58, 76, '#ffffff', 2.2]] as const) {
    b.at(x, z, turn).add('box', colour, [0, 0.35, 0], [2.2, 1, 5]).add('box', '#fff8ec', [0, 0.9, 0], [2.4, 0.16, 5.1]).add('box', '#ffffff', [0, 1.7, -1], [1.4, 1.5, 1.7]).add('cylinder', '#8a6242', [0, 2.8, 0.8], [0.07, 4, 0.07])
      .add('cone', colour, [0, 0.4, 3], [1.1, 1.3, 0.55], [Math.PI / 2, 0, 0]);
  }

  // Bunting round the ground
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2;
    b.at(Math.sin(a) * 46.5, Math.cos(a) * 46.5, a).add('cylinder', '#ffffff', [0, 1.1, 0], [0.07, 2.2, 0.07]);
    for (let k = 1; k < 9; k++) {
      const at = a + (k / 9) * (Math.PI / 15);
      b.at(Math.sin(at) * 46.5, Math.cos(at) * 46.5, at).add('cone', ['#ff6246', '#ffd84d', '#0a6c7a', '#ffffff'][(i + k) % 4]!, [0, 2.1 - Math.sin((k / 9) * Math.PI) * 0.6, 0], [0.2, 0.42, 0.05], [Math.PI, 0, 0]);
    }
  }

  for (let x = -63; x <= 63; x += 14) { lamp(x, -55.5); if (Math.abs(x - 24) > 5) lamp(x, 48.5); if (Math.abs(x) > 20) lamp(x, -81); }
  for (const [x, z] of [[-14, -65], [14, -65], [-30, 51], [2, 51], [44, 51]] as const) {
    b.at(x, z).add('box', '#c99a6b', [0, 0.5, 0], [2.2, 0.12, 0.7]).add('box', '#c99a6b', [0, 0.95, -0.32], [2.2, 0.5, 0.1]).add('box', DEEP, [-0.8, 0.25, 0], [0.1, 0.5, 0.6]).add('box', DEEP, [0.8, 0.25, 0], [0.1, 0.5, 0.6]);
  }
  for (let i = 0; i < 26; i++) tree((i % 2 ? 1 : -1) * random(69, 74), -104 + i * 6, random(0.9, 1.4));
  for (const [x, z] of [[-50, -40], [-42, -46], [43, -45], [52, -38], [50, 38], [44, 43], [-46, 40], [-52, 32], [-22, -74], [21, -75], [17, -66]] as const) tree(x, z, 1.1);
  for (let i = 0; i < 70; i++) tree(random(-150, 150), random(-190, -112), random(1.2, 2.2));
  for (const [x, z, r, h, colour] of [[-110, -190, 90, 50, '#6aa858'], [40, -215, 120, 62, '#5e9c58'], [150, -170, 80, 44, '#74b062'], [-175, -40, 75, 34, '#71ae60'], [178, -30, 72, 38, '#67a458'], [-150, 70, 42, 20, '#86b970'], [160, 72, 44, 22, '#7fb26b']] as const) {
    b.at(x, z).add('sphere', colour, [0, -3, 0], [r, h, r * 0.8]);
  }

  const mesh = b.build();
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { lamps, lighthouse: { x: 24, y: 13.6, z: 111 } };
}
