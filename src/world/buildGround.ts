import * as THREE from 'three';
import { choose, random } from '@/engine/math';
import { BOUNDARY } from '@/rules/pitch';

const SIZE = 190;
const CENTRE_Z = -27;

function paint() {
  const px = 1536;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = px;
  const c = canvas.getContext('2d')!;
  const s = px / SIZE;
  const X = (v: number) => (v + SIZE / 2) * s;
  const Z = (v: number) => (v + SIZE / 2 - CENTRE_Z) * s;
  const rect = (colour: string, x: number, z: number, w: number, d: number) => { c.fillStyle = colour; c.fillRect(X(x), Z(z), w * s, d * s); };

  rect('#86bd62', -95, -122, 190, 190);
  for (let i = 0; i < 900; i++) {
    c.fillStyle = choose(['#7cb35a', '#8fc76c', '#82b95e']);
    c.beginPath();
    c.arc(random(0, px), random(0, px), random(4, 15), 0, 7);
    c.fill();
  }
  rect('#f0d69c', -95, 54, 190, 20); // beach
  for (let i = 0; i < 260; i++) rect('#e0c184', random(-95, 95), random(55, 68), random(0.4, 1.7), 0.25);
  const path = '#dfc3a6';
  rect(path, -95, 49, 190, 5.5);
  rect(path, -95, -64, 190, 8);
  rect(path, -95, -90, 190, 8);
  rect(path, -17, -90, 34, 34);
  for (const x of [-67, -24, 20, 66]) rect(path, x, -90, 5, 30);
  rect(path, -66, -60, 5, 112);
  rect(path, 61, -60, 5, 112);
  for (let x = -90; x < 90; x += 3) { rect('#ceae8f', x, -64, 0.15, 8); rect('#ceae8f', x, 49, 0.15, 5.5); }

  c.save(); // mown stripes inside the boundary
  c.beginPath();
  c.arc(X(0), Z(0), 45 * s, 0, 7);
  c.clip();
  for (let i = 0; i < 15; i++) rect(i % 2 ? '#5fa84c' : '#70b859', -45 + i * 6, -46, 6, 92);
  c.restore();
  rect('#d3b67c', -1.7, -11.5, 3.4, 23);
  rect('#dec38c', -1.2, -11, 2.4, 22);
  for (const z of [-8, 8.1]) rect('#ffffff', -1.8, z, 3.6, 0.2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function buildGround(scene: THREE.Scene) {
  const lie = (mesh: THREE.Mesh, y: number, z: number) => { mesh.rotation.x = -Math.PI / 2; mesh.position.set(0, y, z); scene.add(mesh); return mesh; };
  lie(new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), new THREE.MeshLambertMaterial({ map: paint() })), 0, CENTRE_Z).receiveShadow = true;
  lie(new THREE.Mesh(new THREE.PlaneGeometry(900, 500), new THREE.MeshLambertMaterial({ color: '#7cb35a' })), -0.25, -184);
  lie(new THREE.Mesh(new THREE.TorusGeometry(BOUNDARY, 0.13, 6, 90), new THREE.MeshLambertMaterial({ color: '#ffffff' })), 0.12, 0);
}
