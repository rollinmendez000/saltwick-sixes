import * as THREE from 'three';
import type { Engine } from '@/engine/Engine';
import type { Spot } from '@/rules/types';

export class MatchCamera {
  private wantAt = new THREE.Vector3();
  private wantLook = new THREE.Vector3();
  private look = new THREE.Vector3();
  constructor(private engine: Engine) {}

  behindBatter() {
    const n = this.engine.narrow;
    this.wantAt.set(0.1, n ? 3.9 : 3.4, n ? 15.2 : 14.6);
    this.wantLook.set(0, n ? 0.4 : 0.7, -4);
  }
  behindBowler() {
    const n = this.engine.narrow;
    this.wantAt.set(0.1, n ? 6.4 : 4.8, n ? -23 : -21.5);
    this.wantLook.set(0, n ? -1.3 : 0, 1);
  }
  /** Stands behind the batter, facing the way the ball was hit. */
  followBall(ball: THREE.Vector3, direction: Spot) {
    const lean = 0.38;
    this.wantAt.set(-direction.x * 9 + ball.x * lean, 6.4 + Math.min(5, ball.y * 0.25), 8 - direction.z * 9 + (ball.z - 8) * lean);
    this.wantLook.set(ball.x, Math.max(0.5, ball.y * 0.8), ball.z);
  }
  /** Low and side-on, for replays of a hit. */
  besideBall(ball: THREE.Vector3, direction: Spot) {
    const out = 11;
    const x = ball.x * 0.72 + direction.z * out;
    const z = 8 + (ball.z - 8) * 0.72 - direction.x * out;
    const inside = Math.min(1, 41 / Math.hypot(x, z));
    this.wantAt.set(x * inside, 2 + ball.y * 0.35, z * inside);
    this.wantLook.set(ball.x, Math.max(0.8, ball.y), ball.z);
  }
  /** Close to the stumps, for replays of a wicket. */
  besideStumps() {
    this.wantAt.set(3.4, 1.1, 11.6);
    this.wantLook.set(0, 0.7, 8);
  }
  update(dt: number, cut = false) {
    const ease = cut ? 1 : 1 - Math.exp(-dt * 5);
    this.engine.camera.position.lerp(this.wantAt, ease);
    this.look.lerp(this.wantLook, Math.min(1, ease * 1.8));
    this.engine.camera.lookAt(this.look);
  }
}
