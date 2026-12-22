import * as THREE from 'three';

type Shape = 'box' | 'cylinder' | 'cone' | 'sphere' | 'rock' | 'roof';
type Triple = readonly [number, number, number];

function roofGeometry() {
  const [a, b, c, d, e, f] = [[-0.5, 0, 0.5], [0.5, 0, 0.5], [0, 1, 0.5], [-0.5, 0, -0.5], [0.5, 0, -0.5], [0, 1, -0.5]] as const;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([a, b, c, e, d, f, b, e, f, b, f, c, d, a, c, d, c, f].flat(), 3));
  g.computeVertexNormals();
  return g;
}
const flat = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);
const SHAPES: Record<Shape, THREE.BufferGeometry> = {
  box: flat(new THREE.BoxGeometry(1, 1, 1)),
  cylinder: flat(new THREE.CylinderGeometry(1, 1, 1, 12)),
  cone: flat(new THREE.ConeGeometry(1, 1, 10)),
  sphere: flat(new THREE.SphereGeometry(1, 12, 9)),
  rock: flat(new THREE.IcosahedronGeometry(1, 1)),
  roof: roofGeometry(),
};
const material = new THREE.MeshLambertMaterial({ vertexColors: true });

/** Merges many coloured shapes into one mesh, so a whole town costs a single draw call. */
export class Batch {
  private parts: { position: Float32Array; normal: Float32Array; colour: THREE.Color }[] = [];
  private origin = new THREE.Matrix4();

  /** Moves the origin that later shapes are placed from. */
  at(x: number, z: number, turn = 0) {
    this.origin.makeRotationY(turn).setPosition(x, 0, z);
    return this;
  }

  add(shape: Shape, colour: string, position: Triple, size: Triple, rotation: Triple = [0, 0, 0]) {
    const m = new THREE.Matrix4()
      .compose(new THREE.Vector3(...position), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), new THREE.Vector3(...size))
      .premultiply(this.origin);
    const g = SHAPES[shape].clone().applyMatrix4(m);
    this.parts.push({ position: g.getAttribute('position').array as Float32Array, normal: g.getAttribute('normal').array as Float32Array, colour: new THREE.Color(colour) });
    return this;
  }

  build({ shadows = true } = {}) {
    const length = this.parts.reduce((n, p) => n + p.position.length, 0);
    const position = new Float32Array(length);
    const normal = new Float32Array(length);
    const colour = new Float32Array(length);
    let o = 0;
    for (const p of this.parts) {
      position.set(p.position, o);
      normal.set(p.normal, o);
      for (let i = 0; i < p.position.length; i += 3) p.colour.toArray(colour, o + i);
      o += p.position.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = mesh.receiveShadow = shadows;
    return mesh;
  }
}
