import * as THREE from 'three';
import { clamp, prefersCalm, random } from '@/engine/math';

interface Mood { at: number; low: string; mid: string; top: string; fog: string; sun: string; sunPower: number; sky: string; ground: string; skyPower: number; lamps: number }
const DAY = { low: '#ffe9c9', mid: '#cdf0ee', top: '#3aa6cc', fog: '#cdeeea', sun: '#fff1d2', sunPower: 2.5, sky: '#e4f8ff', ground: '#b7a27c', skyPower: 2.1, lamps: 0 };
const EVENING = { low: '#a78bc4', mid: '#6675b8', top: '#2b3d78', fog: '#7a80b6', sun: '#b9c4ff', sunPower: 1.3, sky: '#b4bff2', ground: '#746d8c', skyPower: 1.9, lamps: 1 };
/** One day, from 0 to 1. Evenings stay light enough to play in. */
const MOODS: readonly Mood[] = [
  { at: 0, low: '#ffd9b8', mid: '#dbeeea', top: '#62b3d4', fog: '#e2ebe0', sun: '#ffe2bb', sunPower: 2.1, sky: '#e9f3ff', ground: '#b7a27c', skyPower: 2, lamps: 0 },
  { at: 0.1, ...DAY },
  { at: 0.52, ...DAY },
  { at: 0.64, low: '#ffc680', mid: '#ffe0b5', top: '#5c9fc6', fog: '#f4dcb8', sun: '#ffc27a', sunPower: 2.5, sky: '#fff0d8', ground: '#b58f68', skyPower: 1.9, lamps: 0.2 },
  { at: 0.73, low: '#ff936c', mid: '#f7b0a2', top: '#6273b4', fog: '#e6aea4', sun: '#ff9f6b', sunPower: 1.9, sky: '#ffd9d0', ground: '#8f6f78', skyPower: 1.8, lamps: 0.9 },
  { at: 0.8, ...EVENING },
  { at: 0.93, ...EVENING },
  { at: 1, low: '#ffd9b8', mid: '#dbeeea', top: '#62b3d4', fog: '#e2ebe0', sun: '#ffe2bb', sunPower: 2.1, sky: '#e9f3ff', ground: '#b7a27c', skyPower: 2, lamps: 0 },
];
const DAY_LENGTH = 480;
const DROPS = 900;
const BOX = 18;

/** The sky, sun, lamps and rain. */
export class Atmosphere {
  /** Time of day, from 0 (dawn) round to 1. */
  time = 0.14;
  /** 0 is dry, 1 is pouring. */
  rain = 0;
  raining = false;
  readonly sun = new THREE.DirectionalLight('#ffffff', 2.5);
  private hemisphere = new THREE.HemisphereLight('#ffffff', '#ffffff', 2);
  private fog = new THREE.Fog('#ffffff', 120, 400);
  private dome: THREE.Mesh<THREE.SphereGeometry>;
  private cloud = new THREE.MeshLambertMaterial({ color: '#ffffff', fog: false });
  private glow = new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  private beam = new THREE.Group();
  private beamMaterial = new THREE.MeshBasicMaterial({ color: '#fff2b8', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false });
  private drops: THREE.LineSegments;
  private untilRepaint = 0;
  private untilWeather = random(150, 280);

  constructor(scene: THREE.Scene, lamps: readonly { x: number; z: number }[], lighthouse: { x: number; y: number; z: number }) {
    scene.fog = this.fog;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0012;
    Object.assign(this.sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 160 });

    const g = new THREE.SphereGeometry(500, 24, 24);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3), 3));
    this.dome = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }));

    const halos = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 12, 9), this.glow, lamps.length);
    lamps.forEach((l, i) => halos.setMatrixAt(i, new THREE.Matrix4().makeTranslation(l.x, 3.95, l.z)));
    halos.frustumCulled = false;

    for (const side of [0, Math.PI]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(7, 70, 16, 1, true), this.beamMaterial);
      cone.rotation.set(0, 0, Math.PI / 2 + side);
      cone.position.x = side ? 35 : -35;
      this.beam.add(cone);
    }
    this.beam.position.set(lighthouse.x, lighthouse.y, lighthouse.z);

    this.drops = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#dff3f7', transparent: true, opacity: 0 }));
    const points = new Float32Array(DROPS * 6);
    for (let i = 0; i < DROPS; i++) {
      const [x, y, z] = [random(-BOX, BOX), random(0, BOX), random(-BOX, BOX)];
      points.set([x, y, z, x + 0.05, y + 0.75, z], i * 6);
    }
    this.drops.geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
    this.drops.frustumCulled = false;
    this.drops.visible = false;

    scene.add(this.sun, this.sun.target, this.hemisphere, this.dome, halos, this.beam, this.drops);
    this.repaint();
  }

  get cloudMaterial() { return this.cloud; }

  /** Keeps the sharp part of the shadows around whatever matters on screen. */
  follow(x: number, z: number) {
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x - 38, 62, z - 26);
  }

  update(dt: number, camera: THREE.Camera) {
    this.time = (this.time + dt / DAY_LENGTH) % 1;
    if ((this.untilWeather -= dt) <= 0) {
      this.raining = !this.raining;
      this.untilWeather = this.raining ? random(40, 70) : random(200, 360);
    }
    this.rain = clamp(this.rain + (this.raining ? dt : -dt) / 6, 0, 1);
    if ((this.untilRepaint -= dt) <= 0) { this.repaint(); this.untilRepaint = 0.4; }
    if (!prefersCalm) this.beam.rotation.y += dt * 0.5;
    this.drops.visible = this.rain > 0.02 && !prefersCalm;
    if (!this.drops.visible) return;
    (this.drops.material as THREE.LineBasicMaterial).opacity = this.rain * 0.65;
    this.drops.position.set(camera.position.x, camera.position.y - BOX / 2, camera.position.z);
    const points = this.drops.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < DROPS; i++) {
      let y = points.getY(i * 2) - dt * 22;
      if (y < 0) y += BOX;
      points.setY(i * 2, y);
      points.setY(i * 2 + 1, y + 0.75);
    }
    points.needsUpdate = true;
  }

  repaint() {
    const next = Math.max(1, MOODS.findIndex((m) => m.at >= this.time));
    const [a, b] = [MOODS[next - 1]!, MOODS[next]!];
    const k = (this.time - a.at) / (b.at - a.at);
    const grey = new THREE.Color('#9db3bb');
    const colour = (key: 'low' | 'mid' | 'top' | 'fog' | 'sun' | 'sky' | 'ground', dull = 0.65) => new THREE.Color(a[key]).lerp(new THREE.Color(b[key]), k).lerp(grey, this.rain * dull);
    const number = (key: 'sunPower' | 'skyPower' | 'lamps') => a[key] + (b[key] - a[key]) * k;
    const [low, mid, top] = [colour('low'), colour('mid'), colour('top', 0.5)];

    const g = this.dome.geometry;
    const position = g.getAttribute('position');
    const paint = g.getAttribute('color') as THREE.BufferAttribute;
    const c = new THREE.Color();
    for (let i = 0; i < position.count; i++) {
      const h = clamp(position.getY(i) / 340, 0, 1);
      c.copy(low).lerp(mid, clamp(h * 6, 0, 1)).lerp(top, h);
      paint.setXYZ(i, c.r, c.g, c.b);
    }
    paint.needsUpdate = true;
    this.fog.color.copy(colour('fog'));
    this.fog.near = 120 - this.rain * 60;
    this.sun.color.copy(colour('sun', 0.4));
    this.sun.intensity = number('sunPower') * (1 - this.rain * 0.5);
    this.hemisphere.color.copy(colour('sky', 0.3));
    this.hemisphere.groundColor.copy(colour('ground', 0.2));
    this.hemisphere.intensity = number('skyPower');
    this.cloud.emissive.copy(mid).multiplyScalar(0.55);
    const lamps = Math.max(number('lamps'), this.rain * 0.4);
    this.glow.opacity = lamps * 0.4;
    this.beamMaterial.opacity = lamps * 0.13;
    this.beam.visible = lamps > 0.05;
  }
}
