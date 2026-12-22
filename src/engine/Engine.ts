import * as THREE from 'three';
import { ExploreMode } from '@/modes/ExploreMode';
import type { MatchChoice } from '@/modes/match/setup';
import { MatchMode } from '@/modes/MatchMode';
import type { Mode } from '@/modes/Mode';
import { TitleMode } from '@/modes/TitleMode';
import { OnlineMatch } from '@/net/OnlineMatch';
import { game, setGame, updateSave, useGame } from '@/state/store';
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
  /** The room of an online match, from opening it to leaving it. */
  online: OnlineMatch | null = null;
  private slowFrames = 0;
  private light = false;
  private stopWatching: () => void;
  private mode: Mode | null = null;
  private last = 0;
  private time = 0;
  private resizer: ResizeObserver;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.scene.add(this.confetti.mesh);

    this.world = new World(this.scene);
    this.input = new Input(canvas, () => this.mode);
    this.title = new TitleMode(this);
    this.explore = new ExploreMode(this);
    this.match = new MatchMode(this);
    this.audio.setMuted(game().save.muted);
    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(canvas);
    this.applyGraphics();
    this.stopWatching = useGame.subscribe((now, before) => {
      if (now.save.graphics !== before.save.graphics) this.applyGraphics();
      if (now.online?.here !== before.online?.here && now.screen === 'match') this.match.refresh();
    });
    this.setMode(this.title);
  }

  start() { this.renderer.setAnimationLoop((ms) => this.frame(ms)); }

  /** True on phones held upright, where cameras need to stand further back. */
  get narrow() { return this.camera.aspect < 0.8; }

  /** Auto starts with full graphics and steps down if the device cannot keep up. */
  private applyGraphics(light = game().save.graphics === 'light') {
    this.light = light;
    this.slowFrames = 0;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, light ? 1 : 1.8));
    this.world.sky.sun.castShadow = !light;
    this.world.crowd.thin(light);
    this.resize();
  }
  private watchSpeed(seconds: number) {
    if (this.light || game().save.graphics !== 'auto' || seconds > 0.5) return; // long gaps mean the tab was hidden
    this.slowFrames = Math.max(0, this.slowFrames + (seconds > 1 / 40 ? 1 : -2));
    if (this.slowFrames > 90) this.applyGraphics(true);
  }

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
  returnToTown(keepRoom = false) {
    if (!keepRoom) this.leaveRoom();
    this.fadeTo(() => this.setMode(this.explore));
  }

  async openRoom(overs: number) {
    this.leaveRoom();
    this.online = await OnlineMatch.create(overs, () => this.startOnline());
  }
  joinRoom(code: string) {
    this.leaveRoom();
    this.online = new OnlineMatch(code, () => this.startOnline()).connect();
  }
  leaveRoom() {
    this.online?.leave();
    this.online = null;
  }
  private startOnline() {
    setGame({ dialog: null, menuOpen: false, fieldOpen: false });
    this.playMatch('online');
  }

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
    this.watchSpeed((ms - this.last) / 1000);
    const dt = Math.min(0.045, (ms - this.last) / 1000);
    this.last = ms;
    if (dt > 0) this.step(dt);
    this.render();
  }
  step(dt: number) {
    this.time += dt;
    this.world.update(dt, this.time, this.camera);
    this.audio.setRain(this.world.sky.rain);
    this.mode?.update(dt, this.time);
    this.confetti.update(dt);
  }
  render() {
    const focus = this.mode?.focus() ?? { x: 0, z: 0 };
    this.world.sky.follow(focus.x, focus.z);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.stopWatching();
    this.leaveRoom();
    this.resizer.disconnect();
    this.input.dispose();
    this.renderer.dispose();
  }
}
