import * as THREE from 'three';
import { Batch } from '@/engine/Batch';
import { choose, clamp, prefersCalm, random } from '@/engine/math';
import { buildGround } from './buildGround';
import { buildTown } from './buildTown';
import { Colliders } from './Colliders';
import { Crowd } from './Crowd';

/** Saltwick itself: the parts that every mode shares. */
export class World {
  readonly solid = new Colliders();
  readonly crowd: Crowd;
  private sea: THREE.Mesh<THREE.PlaneGeometry>;
  private seaRest: Float32Array;
  private foam: THREE.Mesh;
  private clouds: THREE.Mesh[] = [];
  private board = document.createElement('canvas');
  private boardTexture: THREE.CanvasTexture;

  constructor(scene: THREE.Scene) {
    scene.add(this.makeSky());
    buildGround(scene);
    buildTown(scene, this.solid);
    this.crowd = new Crowd(scene);

    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(700, 360, 70, 36), new THREE.MeshPhongMaterial({ color: '#1f9fb0', flatShading: true, shininess: 60, specular: '#5fb8bb' }));
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.position.set(0, -0.35, 246);
    this.seaRest = (this.sea.geometry.getAttribute('position').array as Float32Array).slice();
    this.foam = new THREE.Mesh(new THREE.PlaneGeometry(700, 2.4), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7 }));
    this.foam.rotation.x = -Math.PI / 2;
    this.foam.position.set(0, 0.03, 67);
    scene.add(this.sea, this.foam);
    this.moveSea(0);

    for (let i = 0; i < 11; i++) {
      const puff = new Batch();
      for (let k = 0; k < 5; k++) puff.add('rock', '#ffffff', [k * 7 - 14, random(-1, 2), random(-3, 3)], [random(5, 9), random(3, 5), random(4, 7)]);
      const cloud = puff.build({ shadows: false });
      cloud.material = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#a9c6cc', fog: false });
      cloud.position.set(random(-330, 330), random(85, 150), choose([-1, 1]) * random(170, 330));
      this.clouds.push(cloud);
      scene.add(cloud);
    }

    this.board.width = 512;
    this.board.height = 256;
    this.boardTexture = new THREE.CanvasTexture(this.board);
    this.boardTexture.colorSpace = THREE.SRGBColorSpace;
    const turn = -1.1;
    scene.add(new Batch().at(50, -24, turn).add('box', '#0a4a59', [0, 4.4, 0], [10, 5.4, 0.6]).add('cylinder', '#ffffff', [-4, 1, 0], [0.18, 3, 0.18]).add('cylinder', '#ffffff', [4, 1, 0], [0.18, 3, 0.18]).build());
    const face = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 4.8), new THREE.MeshBasicMaterial({ map: this.boardTexture }));
    face.position.set(50 + Math.sin(turn) * 0.34, 4.4, -24 + Math.cos(turn) * 0.34);
    face.rotation.y = turn;
    scene.add(face);
    this.solid.add(50, -24, 6, 9);
  }

  /** Writes the big scoreboard beside the ground. */
  showScore(top: string, middle: string, bottom: string) {
    const c = this.board.getContext('2d')!;
    c.fillStyle = '#06323d';
    c.fillRect(0, 0, 512, 256);
    c.textAlign = 'center';
    for (const [text, colour, size, y] of [[top, '#9fe3cf', 38, 54], [middle, '#ffffff', 92, 150], [bottom, '#ffd84d', 38, 220]] as const) {
      c.fillStyle = colour;
      c.font = `700 ${size}px Fredoka, Arial, sans-serif`;
      c.fillText(text, 256, y, 480);
    }
    this.boardTexture.needsUpdate = true;
  }

  update(dt: number, time: number) {
    this.crowd.update(dt, time);
    if (prefersCalm) return;
    this.moveSea(time);
    this.foam.position.z = 67.2 + Math.sin(time * 0.8) * 0.8;
    for (const c of this.clouds) c.position.x = c.position.x > 340 ? -340 : c.position.x + dt * 1.6;
  }

  private moveSea(time: number) {
    const position = this.sea.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < position.count; i++) {
      position.setZ(i, Math.sin(this.seaRest[i * 3]! * 0.09 + time * 1.1) * 0.3 + Math.sin(this.seaRest[i * 3 + 1]! * 0.16 + time * 0.8) * 0.3);
    }
    position.needsUpdate = true;
  }

  private makeSky() {
    const g = new THREE.SphereGeometry(500, 24, 24);
    const [low, mid, top] = ['#ffe9c9', '#cdf0ee', '#3aa6cc'].map((c) => new THREE.Color(c)) as [THREE.Color, THREE.Color, THREE.Color];
    const position = g.getAttribute('position');
    const colours: number[] = [];
    for (let i = 0; i < position.count; i++) {
      const h = clamp(position.getY(i) / 340, 0, 1);
      colours.push(...low.clone().lerp(mid, clamp(h * 6, 0, 1)).lerp(top, h).toArray());
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }));
  }
}
