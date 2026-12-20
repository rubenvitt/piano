import { hueFor } from './notes';

interface Trail {
  midi: number;
  velocity: number;
  start: number;
  end: number | null;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  hue: number;
}

/**
 * Notes rise from their key as glowing ribbons: the ribbon grows while the
 * key is held and drifts up once released. Sparks burst on each strike.
 */
export class Visualizer {
  private ctx: CanvasRenderingContext2D;
  private trails: Trail[] = [];
  private open = new Map<number, Trail>();
  private sparks: Spark[] = [];
  private speed = 140; // px per second
  private dpr = 1;

  constructor(
    private canvas: HTMLCanvasElement,
    private keyRect: (midi: number) => DOMRect | undefined,
  ) {
    this.ctx = canvas.getContext('2d')!;
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    const loop = (t: number) => {
      this.draw(t / 1000);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  noteOn(midi: number, velocity: number): void {
    this.noteOff(midi);
    const now = performance.now() / 1000;
    const t: Trail = { midi, velocity, start: now, end: null };
    this.trails.push(t);
    this.open.set(midi, t);
    const r = this.keyRect(midi);
    const c = this.canvas.getBoundingClientRect();
    if (r) {
      const x = r.left + r.width / 2 - c.left;
      const hue = hueFor(midi);
      const n = 6 + Math.round(velocity * 10);
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
        const s = 60 + Math.random() * 160 * velocity;
        this.sparks.push({ x, y: c.height, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, hue });
      }
    }
  }

  noteOff(midi: number): void {
    const t = this.open.get(midi);
    if (t) {
      t.end = performance.now() / 1000;
      this.open.delete(midi);
    }
  }

  private resize(): void {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.round(r.width * this.dpr);
    this.canvas.height = Math.round(r.height * this.dpr);
  }

  private last = 0;
  private draw(now: number): void {
    const dt = this.last ? Math.min(0.05, now - this.last) : 0;
    this.last = now;
    const { ctx, dpr } = this;
    const c = this.canvas.getBoundingClientRect();
    const W = c.width;
    const H = c.height;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';

    const nowMs = performance.now() / 1000;
    this.trails = this.trails.filter((t) => t.end === null || H - (nowMs - t.end) * this.speed > -20);
    for (const t of this.trails) {
      const r = this.keyRect(t.midi);
      if (!r) continue;
      const x = r.left - c.left + r.width * 0.18;
      const w = r.width * 0.64;
      const bottom = t.end === null ? H : H - (nowMs - t.end) * this.speed;
      const top = H - (nowMs - t.start) * this.speed;
      if (bottom < 0) continue;
      const hue = hueFor(t.midi);
      const alpha = 0.35 + t.velocity * 0.6;
      const g = ctx.createLinearGradient(0, top, 0, bottom);
      g.addColorStop(0, `hsla(${hue}, 80%, 72%, ${alpha * 0.15})`);
      g.addColorStop(1, `hsla(${hue}, 78%, 66%, ${alpha})`);
      ctx.shadowColor = `hsla(${hue}, 90%, 62%, 0.8)`;
      ctx.shadowBlur = 18;
      ctx.fillStyle = g;
      roundRect(ctx, x, Math.max(top, -10), w, Math.max(4, bottom - Math.max(top, -10)), Math.min(8, w / 2));
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    for (const s of this.sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 120 * dt;
      s.life -= dt * 1.4;
      if (s.life <= 0) continue;
      ctx.fillStyle = `hsla(${s.hue}, 100%, 75%, ${s.life})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 1.6 + s.life * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);
    ctx.globalCompositeOperation = 'source-over';
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
