import { detectPitch, freqToMidi, rms } from './pitch';

export interface NoteFrame {
  /** a newly struck note, if any */
  note: number | null;
  /** current pitch, if one is clear */
  midi: number | null;
  cents: number;
  /** input level 0..1 */
  level: number;
}

/**
 * Turns a stream of analysis windows into note events. Detects the pitch of
 * single notes (YIN) and new attacks, so a key struck twice counts twice.
 * Pure logic, independent of Web Audio, so it can be tested with recordings.
 */
export class NoteTracker {
  private lastNote: number | null = null;
  private lastLevel = 0;
  private stable = 0;
  private candidate: number | null = null;
  private armed = true;
  private floor = 0.004;
  /** after an attack, wait until the analysis window holds mostly the new sound */
  private settleUntil = 0;

  constructor(private sampleRate: number) {}

  process(buf: Float32Array, now: number): NoteFrame {
    const level = rms(buf);
    if (level < this.floor * 2) this.floor = this.floor * 0.995 + level * 0.005; // adapt to the room
    const gate = Math.max(0.006, this.floor * 3);
    const norm = Math.min(1, level / 0.25);
    const quiet: NoteFrame = { note: null, midi: null, cents: 0, level: norm };

    if (level < gate) {
      this.lastNote = null;
      this.candidate = null;
      this.stable = 0;
      this.armed = true;
      this.lastLevel = level;
      return quiet;
    }
    // attack: somewhere in the newer half of the window, a short block is much
    // louder than the blocks just before it (works at any frame rate)
    const n = buf.length;
    const block = 512;
    const blocks: number[] = [];
    for (let i = 0; i + block <= n; i += block) blocks.push(rms(buf.subarray(i, i + block)));
    let attack = level > this.lastLevel * 1.8 && level > gate * 1.5;
    for (let i = Math.max(2, blocks.length >> 1); i < blocks.length && !attack; i++) {
      attack = blocks[i] > gate * 1.5 && blocks[i] > 1.6 * Math.max(blocks[i - 1], blocks[i - 2]);
    }
    this.lastLevel = level;
    if (attack && now >= this.settleUntil) {
      this.armed = true;
      this.candidate = null;
      this.stable = 0;
      this.settleUntil = now + ((n * 0.6) / this.sampleRate) * 1000;
    }
    if (now < this.settleUntil) return quiet;

    const p = detectPitch(buf, this.sampleRate);
    if (!p || p.clarity < 0.8) return quiet;
    const exact = freqToMidi(p.freq);
    const midi = Math.round(exact);
    const cents = Math.round((exact - midi) * 100);

    if (midi === this.candidate) this.stable++;
    else {
      this.candidate = midi;
      this.stable = 1;
    }
    let note: number | null = null;
    // two consistent frames; a new pitch or a fresh attack counts as a new note
    if (this.stable >= 2 && (midi !== this.lastNote || this.armed)) {
      this.lastNote = midi;
      this.armed = false;
      if (midi >= 21 && midi <= 108) note = midi;
    }
    return { note, midi, cents, level: norm };
  }
}

/** Listens to an acoustic piano through the microphone. */
export class MicListener {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private raf = 0;

  constructor(private onFrame: (f: NoteFrame) => void) {}

  get active(): boolean {
    return this.stream !== null;
  }

  async start(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    this.ctx = new AudioContext();
    const src = this.ctx.createMediaStreamSource(this.stream);
    const analyser = this.ctx.createAnalyser();
    analyser.fftSize = 4096;
    src.connect(analyser);
    const tracker = new NoteTracker(this.ctx.sampleRate);
    const buf = new Float32Array(analyser.fftSize);
    const loop = () => {
      analyser.getFloatTimeDomainData(buf);
      this.onFrame(tracker.process(buf, performance.now()));
      this.raf = requestAnimationFrame(loop);
    };
    loop();
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close();
    this.stream = null;
    this.ctx = null;
  }
}
