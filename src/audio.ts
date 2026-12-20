import { frequency } from './notes';

interface Voice {
  midi: number;
  out: GainNode;
  stops: AudioScheduledSourceNode[];
  held: boolean; // key physically down
}

/**
 * A small synthesized piano: two layered partial spectra (a bright one that
 * fades quickly and a warm one that rings), a slightly detuned unison string,
 * a hammer noise transient, velocity-dependent brightness and a generated
 * concert-hall reverb. No samples, so it starts instantly and works offline.
 */
export class PianoSynth {
  readonly ctx: AudioContext;
  private master: GainNode;
  private dry: GainNode;
  private wet: GainNode;
  private voices = new Map<number, Voice>();
  private sustained = new Set<Voice>();
  private sustain = false;
  private noise: AudioBuffer;
  private warmWave: PeriodicWave;
  private brightWave: PeriodicWave;

  constructor() {
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.25;
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.8;
    this.dry = this.ctx.createGain();
    this.wet = this.ctx.createGain();
    const reverb = this.ctx.createConvolver();
    reverb.buffer = this.makeImpulse(2.6);
    this.dry.connect(comp);
    this.wet.connect(reverb).connect(comp);
    comp.connect(this.master).connect(this.ctx.destination);
    this.setReverb(0.28);

    this.noise = this.makeNoise(0.08);
    this.warmWave = this.makeWave([1, 0.42, 0.22, 0.12, 0.07, 0.045, 0.03, 0.02]);
    this.brightWave = this.makeWave([0.3, 0.5, 0.45, 0.38, 0.3, 0.24, 0.2, 0.16, 0.12, 0.1, 0.08, 0.06]);
  }

  async resume(): Promise<void> {
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  setVolume(v: number): void {
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }

  setReverb(amount: number): void {
    const t = this.ctx.currentTime;
    this.wet.gain.setTargetAtTime(amount, t, 0.05);
    this.dry.gain.setTargetAtTime(1 - amount * 0.35, t, 0.05);
  }

  setSustain(on: boolean): void {
    this.sustain = on;
    if (!on) {
      for (const v of this.sustained) if (!v.held) this.release(v);
      this.sustained.clear();
    }
  }

  /** velocity 0..1 */
  noteOn(midi: number, velocity = 0.7, when = this.ctx.currentTime): void {
    const existing = this.voices.get(midi);
    if (existing) this.release(existing, when, 0.03); // re-strike damps the old string

    const ctx = this.ctx;
    const f = frequency(midi);
    const vel = Math.max(0.05, Math.min(1, velocity));
    // Lower notes ring much longer than high ones.
    const ring = Math.max(0.6, 9 * Math.pow(110 / f, 0.55));
    const t = when;

    const out = ctx.createGain();
    out.gain.value = 0.22 * Math.pow(vel, 1.3) * this.loudnessComp(f);

    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    const cutoff = Math.min(18000, f * (3 + vel * 14));
    tone.frequency.setValueAtTime(cutoff, t);
    tone.frequency.setTargetAtTime(Math.max(f * 2, cutoff * 0.35), t + 0.01, ring * 0.25);
    tone.Q.value = 0.3;
    tone.connect(out);

    const stops: AudioScheduledSourceNode[] = [];
    const layer = (wave: PeriodicWave, detune: number, level: number, decay: number) => {
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(wave);
      osc.frequency.value = f;
      osc.detune.value = detune;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level, t + 0.004);
      // fast initial drop, then long tail: the typical two-stage piano decay
      g.gain.setTargetAtTime(level * 0.45, t + 0.004, decay * 0.12);
      g.gain.setTargetAtTime(0, t + 0.004 + decay * 0.25, decay * 0.5);
      osc.connect(g).connect(tone);
      osc.start(t);
      osc.stop(t + decay * 4 + 1);
      stops.push(osc);
    };
    layer(this.warmWave, 0, 1, ring);
    layer(this.warmWave, f > 80 ? 1.6 : 0.6, 0.55, ring * 0.9);
    layer(this.brightWave, -1.1, 0.35 + vel * 0.5, ring * 0.25);

    // hammer
    const hammer = ctx.createBufferSource();
    hammer.buffer = this.noise;
    const hf = ctx.createBiquadFilter();
    hf.type = 'bandpass';
    hf.frequency.value = Math.min(9000, f * 6);
    hf.Q.value = 0.8;
    const hg = ctx.createGain();
    hg.gain.setValueAtTime(0.25 * vel * vel, t);
    hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    hammer.connect(hf).connect(hg).connect(out);
    hammer.start(t);
    stops.push(hammer);

    out.connect(this.dry);
    out.connect(this.wet);

    const voice: Voice = { midi, out, stops, held: true };
    this.voices.set(midi, voice);
    // free nodes when the sound has died away
    stops[0].onended = () => {
      if (this.voices.get(midi) === voice) this.voices.delete(midi);
      this.sustained.delete(voice);
      out.disconnect();
    };
  }

  noteOff(midi: number, when = this.ctx.currentTime): void {
    const v = this.voices.get(midi);
    if (!v || !v.held) return;
    v.held = false;
    if (this.sustain) {
      this.sustained.add(v);
      return;
    }
    this.release(v, when);
  }

  allOff(): void {
    for (const v of this.voices.values()) this.release(v, this.ctx.currentTime, 0.05);
    this.sustained.clear();
  }

  private release(v: Voice, when = this.ctx.currentTime, time = 0.11): void {
    v.held = false;
    // the damper does not fully stop the highest strings (no dampers above ~F6)
    const damp = v.midi >= 90 ? time * 6 : time;
    v.out.gain.cancelScheduledValues(when);
    v.out.gain.setValueAtTime(v.out.gain.value, when);
    v.out.gain.setTargetAtTime(0, when, damp);
    for (const s of v.stops) {
      try {
        s.stop(when + damp * 8);
      } catch {
        /* already stopped */
      }
    }
    if (this.voices.get(v.midi) === v) this.voices.delete(v.midi);
  }

  private loudnessComp(f: number): number {
    // tame the very low and very high ends a bit (rough equal-loudness)
    if (f < 100) return 1.35;
    if (f > 2000) return 0.75;
    return 1;
  }

  private makeWave(partials: number[]): PeriodicWave {
    const real = new Float32Array(partials.length + 1);
    const imag = new Float32Array(partials.length + 1);
    partials.forEach((a, i) => (imag[i + 1] = a));
    return this.ctx.createPeriodicWave(real, imag);
  }

  private makeNoise(seconds: number): AudioBuffer {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    return buf;
  }

  private makeImpulse(seconds: number): AudioBuffer {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // darker as it decays
        const a = 0.25 + 0.6 * t;
        lp = lp * a + (Math.random() * 2 - 1) * (1 - a);
        const early = i < rate * 0.08 && Math.random() < 0.002 ? (Math.random() * 2 - 1) * 0.8 : 0;
        d[i] = (lp * 2.2 + early) * Math.pow(1 - t, 2.4);
      }
    }
    return buf;
  }
}
