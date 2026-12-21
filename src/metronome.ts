/** Sample-accurate metronome using a look-ahead scheduler. */
export class Metronome {
  bpm = 80;
  beats = 4;
  running = false;
  private next = 0;
  private beat = 0;
  private timer = 0;
  onBeat: (beat: number) => void = () => {};

  constructor(private ctx: AudioContext) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.beat = 0;
    this.next = this.ctx.currentTime + 0.08;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  stop(): void {
    this.running = false;
    clearInterval(this.timer);
  }

  private schedule(): void {
    while (this.next < this.ctx.currentTime + 0.12) {
      this.click(this.next, this.beat === 0);
      const b = this.beat;
      const delay = Math.max(0, (this.next - this.ctx.currentTime) * 1000);
      window.setTimeout(() => this.onBeat(b), delay);
      this.next += 60 / this.bpm;
      this.beat = (this.beat + 1) % this.beats;
    }
  }

  private click(t: number, accent: boolean): void {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.value = accent ? 1760 : 1175;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(accent ? 0.5 : 0.3, t + 0.001);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(this.ctx.destination);
    o.start(t);
    o.stop(t + 0.06);
  }
}
