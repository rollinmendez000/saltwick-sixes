import { clamp } from '@/engine/math';

interface Block { x: number; z: number; halfW: number; halfD: number }
const BODY = 0.42;
export const PIER = { x: 24, halfWidth: 2.6, start: 65.5, end: 102.5, rockZ: 111, rockRadius: 9.2 } as const;

/** Keeps the walker out of buildings and on dry land, and tells the camera when a wall is in the way. */
export class Colliders {
  private blocks: Block[] = [];
  add(x: number, z: number, width: number, depth: number) { this.blocks.push({ x, z, halfW: width / 2, halfD: depth / 2 }); }

  resolve(p: { x: number; y: number; z: number }) {
    for (const b of this.blocks) {
      const dx = p.x - b.x;
      const dz = p.z - b.z;
      const overX = b.halfW + BODY - Math.abs(dx);
      const overZ = b.halfD + BODY - Math.abs(dz);
      if (overX <= 0 || overZ <= 0) continue;
      if (overX < overZ) p.x += Math.sign(dx || 1) * overX;
      else p.z += Math.sign(dz || 1) * overZ;
    }
    p.x = clamp(p.x, -72, 72);
    p.z = Math.max(p.z, -108);
    const fromRock = Math.hypot(p.x - PIER.x, p.z - PIER.rockZ);
    if (p.z > PIER.start) {
      if (p.z < PIER.end) {
        if (Math.abs(p.x - PIER.x) < 3.4 || p.z > PIER.start + 1) p.x = clamp(p.x, PIER.x - PIER.halfWidth, PIER.x + PIER.halfWidth);
        else p.z = PIER.start;
      } else if (fromRock > PIER.rockRadius) {
        const k = PIER.rockRadius / fromRock;
        p.x = PIER.x + (p.x - PIER.x) * k;
        p.z = PIER.rockZ + (p.z - PIER.rockZ) * k;
      }
    }
    p.y = p.z > 54 && Math.abs(p.x - PIER.x) < (p.z < PIER.end ? 3.1 : 10) ? 0.2 : 0;
  }

  blocksView(x: number, z: number) {
    return this.blocks.some((b) => b.halfW > 1 && Math.abs(x - b.x) < b.halfW + 0.2 && Math.abs(z - b.z) < b.halfD + 0.2);
  }
}
