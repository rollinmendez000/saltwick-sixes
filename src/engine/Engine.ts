import * as THREE from 'three';
import { ExploreMode } from '@/modes/ExploreMode';
import { MatchMode, type MatchChoice } from '@/modes/MatchMode';
import type { Mode } from '@/modes/Mode';
import { TitleMode } from '@/modes/TitleMode';
import { game, setGame, updateSave } from '@/state/store';
import { World } from '@/world/World';
import { Audio } from './Audio';
import { Confetti } from './Confetti';
import { Input } from './Input';

/** Owns the renderer and the loop. Everything that happens in the game lives in a Mode. */
export class Engine {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.2, 700);
  readonly audio = new Audio();
  readonly confetti = new Confetti();
  readonly input: Input;
  readonly world: World;
  readonly explore: ExploreMode;
  readonly match: MatchMode;
  private title: TitleMode;
  private renderer: THREE.WebGLRenderer;
  private sun = new THREE.DirectionalLight('#fff1d2', 2.5);
  private mode: Mode | null = null;
  private last = 0;
  private time = 0;
  private resizer: ResizeObserver;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
    this.renderer.shadowMap.enabled = true;
    this.scene.fog = new THREE.Fog('#cdeeea', 120, 400);
    this.scene.add(new THREE.HemisphereLight('#e4f8ff', '#b7a27c', 2.1));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0012;
    Object.assign(this.sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 160 });
    this.scene.add(this.sun, this.sun.target, this.confetti.mesh);

    this.world = new World(this.scene);
    this.input = new Input(canvas, () => this.mode);
    this.title = new TitleMode(this);
    this.explore = new ExploreMode(this);
    this.match = new MatchMode(this);
    this.audio.setMuted(game().save.muted);
    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(canvas);
    this.resize();
    this.setMode(this.title);
  }

  start() { this.renderer.setAnimationLoop((ms) => this.frame(ms)); }

  /** True on phones held upright, where cameras need to stand further back. */
  get narrow() { return this.camera.aspect < 0.8; }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = this.narrow ? 68 : this.camera.aspect < 1.3 ? 58 : 48;
    this.camera.updateProjectionMatrix();
  }

  setMode(mode: Mode) {
    this.mode?.exit?.();
    this.mode = mode;
    mode.enter?.();
  }

  /** Fades out, runs the change, then fades back in. */
  fadeTo(change: () => void) {
    setGame({ fading: true });
    setTimeout(() => { change(); setGame({ fading: false }); }, 320);
  }

  begin() {
    this.audio.unlock();
    this.setMode(this.explore);
  }
  playMatch(choice: MatchChoice) {
    this.audio.unlock();
    this.fadeTo(() => { this.match.prepare(choice); this.setMode(this.match); });
  }
  returnToTown() { this.fadeTo(() => this.setMode(this.explore)); }

  pay(coins: number) {
    updateSave({ coins: game().save.coins + coins });
    this.audio.coin();
  }
  toggleSound() {
    const muted = !game().save.muted;
    updateSave({ muted });
    this.audio.setMuted(muted);
  }

  private frame(ms: number) {
    const dt = Math.min(0.045, (ms - this.last) / 1000);
    this.last = ms;
    if (dt > 0) this.step(dt);
    this.render();
  }
  step(dt: number) {
    this.time += dt;
    this.world.update(dt, this.time);
    this.mode?.update(dt, this.time);
    this.confetti.update(dt);
  }
  render() {
    const focus = this.mode?.focus() ?? { x: 0, z: 0 };
    this.sun.target.position.set(focus.x, 0, focus.z);
    this.sun.position.set(focus.x - 38, 62, focus.z - 26);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.resizer.disconnect();
    this.input.dispose();
    this.renderer.dispose();
  }
}
