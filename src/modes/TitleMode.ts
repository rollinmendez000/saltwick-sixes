import type { Engine } from '@/engine/Engine';
import { prefersCalm } from '@/engine/math';
import { setGame } from '@/state/store';
import type { Mode } from './Mode';

export class TitleMode implements Mode {
  constructor(private engine: Engine) {}
  enter() {
    setGame({ screen: 'title' });
    this.engine.world.showScore('Saltwick', 'Tide Cup', 'Next match soon');
  }
  update(_dt: number, time: number) {
    const a = prefersCalm ? 0.4 : time * 0.05 + 0.4;
    this.engine.camera.position.set(-34 + Math.sin(a) * 14, 17, -46 + Math.cos(a) * 8);
    this.engine.camera.lookAt(16, 5, 70);
  }
  focus() { return { x: 0, z: -20 }; }
}
