import { choose, random } from './math';

const SCALE = [262, 294, 330, 392, 440, 523, 587];

/** Every sound is generated in the browser, so there are no audio files to load or license. */
export class Audio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private crowd!: GainNode;
  private rain!: GainNode;
  private noise!: AudioBuffer;
  private nextTune = 3;
  private muted = false;

  /** Browsers allow sound only after a tap or key press. */
  unlock() {
    if (this.ctx) return void this.ctx.resume();
    try {
      const ctx = new AudioContext();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.connect(ctx.destination);
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        last = last * 0.97 + (Math.random() * 2 - 1) * 0.03;
        data[i] = last * 9;
      }
      const sea = this.loop(420, 0.12);
      const swell = ctx.createOscillator();
      const depth = ctx.createGain();
      swell.frequency.value = 0.13;
      depth.gain.value = 0.07;
      swell.connect(depth).connect(sea.gain);
      swell.start();
      this.crowd = this.loop(950, 0);
      this.rain = this.loop(2600, 0);
      this.setMuted(this.muted);
    } catch { this.ctx = null; }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ctx) this.master.gain.value = muted ? 0 : 0.6;
  }

  private loop(frequency: number, volume: number) {
    const ctx = this.ctx!;
    const source = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true });
    const gain = new GainNode(ctx, { gain: volume });
    source.connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency, Q: 0.6 })).connect(gain).connect(this.master);
    source.start();
    return gain;
  }

  private tone(frequency: number, seconds = 0.15, type: OscillatorType = 'triangle', volume = 0.2, delay = 0, slideTo?: number) {
    if (!this.ctx) return;
    const start = this.ctx.currentTime + delay;
    const osc = new OscillatorNode(this.ctx, { type, frequency });
    const gain = new GainNode(this.ctx);
    if (slideTo) osc.frequency.setValueAtTime(frequency, start), osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain).connect(this.master);
    osc.start(start);
    osc.stop(start + seconds);
  }

  private thump(frequency: number, seconds: number, volume: number) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const source = new AudioBufferSourceNode(this.ctx, { buffer: this.noise });
    const gain = new GainNode(this.ctx);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    source.connect(new BiquadFilterNode(this.ctx, { type: 'bandpass', frequency })).connect(gain).connect(this.master);
    source.start(now, Math.random());
    source.stop(now + seconds);
  }

  tap() { this.tone(500, 0.05, 'sine', 0.12); }
  coin() { this.tone(880, 0.1); this.tone(1320, 0.2, 'triangle', 0.2, 0.08); }
  bounce() { this.thump(300, 0.07, 1.2); }
  bat(quality: number) { this.thump(1500, 0.09, 3 * quality); this.tone(520, 0.08, 'square', 0.12 * quality, 0, 180); }
  wicket() { [900, 700, 1100].forEach((f, i) => this.tone(f, 0.07, 'square', 0.12, i * 0.05)); }
  win() { [392, 494, 587, 784, 988].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.2, i * 0.13)); }
  lose() { [392, 330, 262].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.18, i * 0.2)); }
  bark() { this.tone(420, 0.09, 'square', 0.09, 0, 210); this.tone(460, 0.1, 'square', 0.09, 0.17, 220); }
  gull() { this.tone(1500, 0.18, 'sawtooth', 0.05, 0, 900); this.tone(1400, 0.2, 'sawtooth', 0.05, 0.22, 850); }

  setRain(amount: number) { if (this.ctx) this.rain.gain.value = amount * 0.5; }

  cheer(volume: number) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const g = this.crowd.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(volume, now + 0.25);
    g.linearRampToValueAtTime(0, now + 2.6);
  }

  /** A few soft notes now and then while you walk about. */
  stroll(dt: number) {
    if (!this.ctx || this.muted || (this.nextTune -= dt) > 0) return;
    this.nextTune = random(2.5, 5);
    let note = Math.floor(random(0, 4));
    for (let i = 0; i < 4; i++) {
      this.tone(SCALE[note]!, 0.7, 'sine', 0.05, i * 0.28);
      note = Math.max(0, Math.min(6, note + choose([-2, -1, 1, 2])));
    }
  }
}
