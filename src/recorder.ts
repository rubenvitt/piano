export type RecInput = { type: 'on'; midi: number; velocity: number } | { type: 'off'; midi: number } | { type: 'sustain'; on: boolean };
export type RecEvent = RecInput & { t: number };

/** Records what you play and plays it back with the original timing. */
export class Recorder {
  private events: RecEvent[] = [];
  private startedAt = 0;
  recording = false;
  private timers: number[] = [];

  get hasTake(): boolean {
    return this.events.length > 0;
  }

  get duration(): number {
    return this.events.length ? this.events[this.events.length - 1].t : 0;
  }

  start(): void {
    this.events = [];
    this.startedAt = performance.now();
    this.recording = true;
  }

  stop(): void {
    this.recording = false;
  }

  push(e: RecInput): void {
    if (!this.recording) return;
    if (this.events.length === 0) this.startedAt = performance.now(); // trim leading silence
    this.events.push({ ...e, t: performance.now() - this.startedAt });
  }

  play(handler: (e: RecEvent) => void, onDone: () => void): void {
    this.cancel();
    for (const e of this.events) this.timers.push(window.setTimeout(() => handler(e), e.t));
    this.timers.push(window.setTimeout(onDone, this.duration + 50));
  }

  cancel(): void {
    this.timers.forEach(clearTimeout);
    this.timers = [];
  }
}
