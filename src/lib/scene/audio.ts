/**
 * Every sound in the game is synthesised on the spot by the Web Audio API:
 * folded paper, a launch whoosh, little chimes, a gull and a paper crash.
 * No files, no loading, and it all switches off with one mute flag.
 */

type Ctx = AudioContext;

export class PaperSound {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private thermalGain: GainNode | null = null;
  private thermalSource: AudioBufferSourceNode | null = null;
  private muted: boolean;

  constructor(muted: boolean) {
    this.muted = muted;
  }

  /** Must be called from a user gesture the first time. */
  resume(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this.noiseBuffer = this.makeNoise(this.ctx);
      this.startThermal();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.5, this.ctx.currentTime, 0.02);
    }
    if (muted) this.setThermal(0);
  }

  private makeNoise(ctx: Ctx): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 1.4);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = 0.96 * last + 0.04 * white;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  private startThermal(): void {
    if (!this.ctx || !this.master || !this.noiseBuffer) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 420;
    filter.Q.value = 0.9;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start();
    this.thermalGain = gain;
    this.thermalSource = source;
  }

  setThermal(level: number): void {
    if (!this.ctx || !this.thermalGain) return;
    const target = this.muted ? 0 : Math.min(0.22, level * 0.22);
    this.thermalGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
  }

  private noise(duration: number, frequency: number, gainValue: number, type: BiquadFilterType = "bandpass"): void {
    if (!this.ctx || !this.master || !this.noiseBuffer || this.muted) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = 0.8;
    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(gainValue, now + duration * 0.15);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(now);
    source.stop(now + duration + 0.05);
  }

  private tone(frequency: number, duration: number, gainValue = 0.14, type: OscillatorType = "sine", delay = 0): void {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(gainValue, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  fold(): void {
    this.noise(0.18, 2100, 0.16, "highpass");
  }

  launch(power: number): void {
    this.noise(0.5 + power * 0.3, 900 + power * 700, 0.22, "bandpass");
    this.tone(180 + power * 120, 0.35, 0.08, "triangle");
  }

  gate(perfect: boolean, combo: number): void {
    const base = perfect ? 880 : 660;
    const steps = Math.min(5, combo);
    for (let i = 0; i < 3; i += 1) {
      this.tone(base * Math.pow(1.122, i + steps * 0.35), 0.22, 0.09, "sine", i * 0.045);
    }
  }

  miss(): void {
    this.tone(210, 0.18, 0.06, "triangle");
  }

  unlock(): void {
    [523, 659, 784, 1046].forEach((frequency, index) => {
      this.tone(frequency, 0.42, 0.08, "sine", index * 0.09);
    });
  }

  gull(): void {
    this.tone(1200, 0.16, 0.05, "sawtooth");
    this.tone(900, 0.2, 0.04, "sawtooth", 0.12);
  }

  crash(): void {
    this.noise(0.7, 320, 0.34, "lowpass");
    this.tone(120, 0.5, 0.16, "triangle");
    this.tone(74, 0.7, 0.12, "sine", 0.06);
  }

  ui(): void {
    this.tone(720, 0.08, 0.06, "sine");
  }

  dispose(): void {
    this.thermalSource?.stop();
    void this.ctx?.close();
    this.ctx = null;
    this.master = null;
    this.thermalGain = null;
    this.thermalSource = null;
  }
}
