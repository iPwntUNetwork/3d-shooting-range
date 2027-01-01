/**
 * The rocket launcher fires the recorded sample in src/sfx; every other
 * facility sound is synthesised at runtime with the Web Audio API.
 */
const ROCKET_LAUNCH_URL = new URL("../../sfx/nieeeeeeen.mp3", import.meta.url).href;

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private reverb: ConvolverNode | null = null;
  private noise: AudioBuffer | null = null;
  private muted = false;
  private motor: { osc: OscillatorNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
  private motorOn = false;
  private samples = new Map<string, AudioBuffer>();
  private sampleLoads = new Map<string, Promise<AudioBuffer | null>>();

  get isMuted(): boolean {
    return this.muted;
  }

  /** must be called from a user gesture */
  async unlock(): Promise<void> {
    if (this.ctx) {
      if (this.ctx.state === "suspended") await this.ctx.resume();
      return;
    }
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(ctx.destination);

    const conv = ctx.createConvolver();
    conv.buffer = this.makeImpulse(ctx, 1.8, 2.6);
    const wet = ctx.createGain();
    wet.gain.value = 0.3;
    conv.connect(wet);
    wet.connect(this.master);
    this.reverb = conv;

    this.noise = this.makeNoise(ctx, 2.2);
    if (ctx.state === "suspended") await ctx.resume();
    this.startMotor(ctx);
    void this.loadSample("rocket", ROCKET_LAUNCH_URL);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.8;
  }

  /* ------------------------------------------------------------------ */

  /** Fetch and decode a recorded sample once, ready for Web Audio playback. */
  private loadSample(id: string, url: string): Promise<AudioBuffer | null> {
    const ready = this.samples.get(id);
    if (ready) return Promise.resolve(ready);
    const pending = this.sampleLoads.get(id);
    if (pending) return pending;
    const ctx = this.ctx;
    if (!ctx) return Promise.resolve(null);
    const promise = (async (): Promise<AudioBuffer | null> => {
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        const buf = await ctx.decodeAudioData(await res.arrayBuffer());
        if (this.ctx !== ctx) return null; // disposed before decode completed
        this.samples.set(id, buf);
        return buf;
      } catch {
        return null;
      }
    })();
    this.sampleLoads.set(id, promise);
    return promise;
  }

  /** Play a decoded sample through the range master bus and room reverb. */
  private playSample(buf: AudioBuffer, t0: number, vol: number, pitch: number, send = 0.8): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.max(0.25, pitch);
    const g = ctx.createGain();
    g.gain.value = Math.max(0, Math.min(2, vol));
    src.connect(g);
    g.connect(this.master);
    if (send > 0 && this.reverb) {
      const s = ctx.createGain();
      s.gain.value = send;
      g.connect(s);
      s.connect(this.reverb);
    }
    src.start(t0);
  }

  private makeNoise(ctx: AudioContext, seconds: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  private makeImpulse(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // early reflections of a hard concrete room
        const env = Math.pow(1 - t, decay);
        d[i] = (Math.random() * 2 - 1) * env * (i < len * 0.02 ? 0.4 : 1);
      }
    }
    return buf;
  }

  private startMotor(ctx: AudioContext): void {
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = 58;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 240;
    filter.Q.value = 2;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master!);
    osc.start();
    this.motor = { osc, gain, filter };
  }

  /** target carrier drive motor */
  setCarrierMotor(active: boolean): void {
    if (!this.ctx || !this.motor || active === this.motorOn) return;
    this.motorOn = active;
    const t = this.ctx.currentTime;
    const g = this.motor.gain.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(active ? 0.05 : 0, t, 0.12);
    this.motor.osc.frequency.setTargetAtTime(active ? 72 : 58, t, 0.2);
  }

  /* ------------------------------------------------------------------ */
  /* synthesis primitives                                                */
  /* ------------------------------------------------------------------ */

  private burst(
    t0: number,
    dur: number,
    gain: number,
    f0: number,
    f1: number,
    q: number,
    type: BiquadFilterType = "bandpass",
    send = 0.5,
    rate = 1,
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.noise || !this.master) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.playbackRate.value = rate * (0.85 + Math.random() * 0.3);
    const flt = ctx.createBiquadFilter();
    flt.type = type;
    flt.Q.value = q;
    flt.frequency.setValueAtTime(f0, t0);
    flt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    if (send > 0 && this.reverb) {
      const s = ctx.createGain();
      s.gain.value = send;
      g.connect(s);
      s.connect(this.reverb);
    }
    src.start(t0, Math.random() * 1.5);
    src.stop(t0 + dur + 0.06);
  }

  private thump(t0: number, f0: number, f1: number, dur: number, gain: number, send = 0.35): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(f0, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    if (send > 0 && this.reverb) {
      const s = ctx.createGain();
      s.gain.value = send;
      g.connect(s);
      s.connect(this.reverb);
    }
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  /* ------------------------------------------------------------------ */

  /** Fallback used only if the recorded rocket sample cannot be decoded. */
  private rocketSynth(t: number, vol: number, p: number): void {
    this.burst(t, 0.16, 0.5 * vol, 3200 * p, 600 * p, 0.7);
    this.burst(t, 1.05, 0.42 * vol, 1500 * p, 110, 0.5, "lowpass", 1.1);
    this.thump(t, 78, 26, 0.5, 0.62 * vol, 0.8);
  }

  play(id: string, opts: { volume?: number; pitch?: number; position?: { x: number; y: number; z: number } } = {}): void {
    if (!this.ctx || !this.master || this.muted) return;
    const vol = opts.volume ?? 1;
    const p = opts.pitch ?? 1;
    const t = this.ctx.currentTime + 0.001;

    switch (id) {
      case "pistol": {
        this.burst(t, 0.085, 0.5 * vol, 2600 * p, 520 * p, 0.9);
        this.burst(t, 0.24, 0.4 * vol, 780 * p, 160, 0.7, "lowpass", 0.8);
        this.thump(t, 140 * p, 46, 0.17, 0.5 * vol);
        break;
      }
      case "rifle": {
        this.burst(t, 0.06, 0.55 * vol, 4200 * p, 900 * p, 0.8);
        this.burst(t, 0.28, 0.46 * vol, 940 * p, 130, 0.6, "lowpass", 0.85);
        this.thump(t, 118 * p, 40, 0.2, 0.55 * vol);
        break;
      }
      case "shotgun": {
        // heavy low boom with a long tail - 12 gauge is mostly noise
        this.burst(t, 0.14, 0.6 * vol, 2400 * p, 380 * p, 0.7);
        this.burst(t, 0.5, 0.5 * vol, 900 * p, 90, 0.45, "lowpass", 1);
        this.thump(t, 96 * p, 30, 0.3, 0.72 * vol, 0.85);
        this.thump(t + 0.02, 62, 24, 0.34, 0.4 * vol, 0.6);
        break;
      }
      case "smg": {
        // snappier and thinner than the rifle, so the auto burst reads fast
        this.burst(t, 0.048, 0.42 * vol, 3400 * p, 780 * p, 1);
        this.burst(t, 0.15, 0.28 * vol, 1000 * p, 180, 0.6, "lowpass", 0.55);
        this.thump(t, 165 * p, 70, 0.075, 0.3 * vol, 0.3);
        break;
      }
      case "sniper": {
        // sharp crack, then the long tail rolling back off the trap
        this.burst(t, 0.045, 0.62 * vol, 5400 * p, 1300 * p, 1.15);
        this.burst(t, 0.85, 0.4 * vol, 1500 * p, 60, 0.38, "lowpass", 1.35);
        this.thump(t, 78, 26, 0.32, 0.5 * vol, 0.7);
        break;
      }
      case "rocket": {
        const sample = this.samples.get("rocket");
        if (sample) {
          this.playSample(sample, t, vol, p, 0.8);
          break;
        }
        // Still decoding on first launch: play as soon as ready.
        // Fall back to the synth only if decoding fails.
        const ctx = this.ctx;
        const pending = this.sampleLoads.get("rocket");
        if (pending) {
          void pending.then((buf) => {
            if (this.ctx !== ctx || this.muted) return;
            const start = Math.max(this.ctx!.currentTime + 0.001, t);
            if (buf) this.playSample(buf, start, vol, p, 0.7);
            else this.rocketSynth(start, vol, p);
          });
        } else {
          this.rocketSynth(t, vol, p);
        }
        break;
      }
      case "dry": {
        this.burst(t, 0.028, 0.18 * vol, 2800, 2000, 3, "bandpass", 0.1);
        this.thump(t, 340, 220, 0.022, 0.1 * vol, 0.05);
        break;
      }
      case "reload": {
        this.burst(t, 0.04, 0.16 * vol, 1900, 1300, 2.5, "bandpass", 0.2);
        this.burst(t + 0.17, 0.05, 0.2 * vol, 1100, 700, 2.2, "bandpass", 0.25);
        this.burst(t + 0.36, 0.035, 0.14 * vol, 2400, 1700, 3, "bandpass", 0.15);
        break;
      }
      case "impact": {
        this.burst(t, 0.055, 0.3 * vol, 3600, 1100, 1.1, "bandpass", 0.9);
        this.thump(t, 420, 130, 0.05, 0.1 * vol, 0.4);
        break;
      }
      case "step": {
        this.burst(t, 0.075, 0.12 * vol, 320, 110, 0.6, "lowpass", 0.3);
        this.thump(t, 95, 55, 0.05, 0.1 * vol, 0.2);
        break;
      }
      case "detonate": {
        this.burst(t, 0.5, 0.5 * vol, 1800, 90, 0.5, "lowpass", 1.2);
        this.thump(t, 62, 22, 0.6, 0.6 * vol, 1);
        break;
      }
      default:
        break;
    }
  }

  resume(): void {
    if (this.ctx && this.ctx.state === "suspended") void this.ctx.resume();
  }

  dispose(): void {
    this.ctx?.close();
    this.ctx = null;
    this.master = null;
    this.samples.clear();
    this.sampleLoads.clear();
  }
}
