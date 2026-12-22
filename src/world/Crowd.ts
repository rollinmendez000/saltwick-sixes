import * as THREE from 'three';
import { choose, random, turnBetween } from '@/engine/math';

const COUNT = 110;

export class Crowd {
  private bodies = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.26, 0.36, 1, 8), new THREE.MeshLambertMaterial(), COUNT);
  private heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.25, 9, 7), new THREE.MeshLambertMaterial(), COUNT);
  private fans = Array.from({ length: COUNT }, () => {
    let angle = random(0.35, Math.PI * 2 - 0.35);
    if (Math.abs(turnBetween(angle, Math.PI)) < 0.22) angle += 0.45; // keep the way to the ground clear
    if (Math.abs(turnBetween(angle, Math.PI * 1.5)) < 0.3) angle += 0.6; // and the club house
    const r = random(48, 50.5);
    return { x: Math.sin(angle) * r, z: Math.cos(angle) * r, offset: random(0, 6) };
  });
  private excitement = 0;
  private matrix = new THREE.Matrix4();

  constructor(scene: THREE.Scene) {
    for (let i = 0; i < COUNT; i++) {
      this.bodies.setColorAt(i, new THREE.Color(choose(['#ff6246', '#ffd84d', '#0a8c9a', '#ffffff', '#d977a0', '#8fcf5a'])));
      this.heads.setColorAt(i, new THREE.Color(choose(['#f2c49b', '#c98d61', '#8c5a3c', '#e5ad80'])));
    }
    this.bodies.frustumCulled = this.heads.frustumCulled = false;
    scene.add(this.bodies, this.heads);
    this.draw(0);
  }
  /** A thinner crowd is quicker to draw on older phones. */
  thin(on: boolean) { this.bodies.count = this.heads.count = on ? COUNT / 2 : COUNT; }
  cheer(seconds: number) { this.excitement = seconds; }
  update(dt: number, time: number) {
    if (this.excitement <= 0) return;
    this.excitement -= dt;
    this.draw(time);
  }
  private draw(time: number) {
    const height = Math.max(0, Math.min(1, this.excitement)) * 0.5;
    this.fans.forEach((f, i) => {
      const y = Math.abs(Math.sin(time * 8 + f.offset)) * height;
      this.bodies.setMatrixAt(i, this.matrix.makeTranslation(f.x, 0.6 + y, f.z));
      this.heads.setMatrixAt(i, this.matrix.makeTranslation(f.x, 1.35 + y, f.z));
    });
    this.bodies.instanceMatrix.needsUpdate = this.heads.instanceMatrix.needsUpdate = true;
  }
}
