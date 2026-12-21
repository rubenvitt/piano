export interface Session {
  start: number; // epoch ms
  end: number;
  notes: number;
}

export interface TrackerOptions {
  /** notes within `startWindow` needed before a session counts as started */
  startNotes: number;
  startWindow: number;
  /** silence after which the session ends */
  idleTimeout: number;
}

const DEFAULTS: TrackerOptions = { startNotes: 4, startWindow: 20_000, idleTimeout: 90_000 };

/**
 * Detects practice sessions automatically from played notes: a few notes
 * in short succession start a session, a longer silence ends it. Time
 * counts from the first to the last note, so pauses at the end don't count.
 */
export class PracticeTracker {
  private opts: TrackerOptions;
  private pending: number[] = [];
  current: Session | null = null;

  constructor(
    private onSessionEnd: (s: Session) => void,
    opts: Partial<TrackerOptions> = {},
  ) {
    this.opts = { ...DEFAULTS, ...opts };
  }

  note(now: number): void {
    this.tick(now);
    if (this.current) {
      this.current.end = now;
      this.current.notes++;
      return;
    }
    this.pending = this.pending.filter((t) => now - t <= this.opts.startWindow);
    this.pending.push(now);
    if (this.pending.length >= this.opts.startNotes) {
      this.current = { start: this.pending[0], end: now, notes: this.pending.length };
      this.pending = [];
    }
  }

  /** Call regularly; closes the session after the idle timeout. */
  tick(now: number): void {
    if (this.current && now - this.current.end > this.opts.idleTimeout) this.finish();
  }

  finish(): void {
    if (!this.current) return;
    const s = this.current;
    this.current = null;
    if (s.end - s.start >= 10_000) this.onSessionEnd(s);
  }

  isActive(): boolean {
    return this.current !== null;
  }
}

export function dayKey(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Minutes practised per local day. */
export function minutesByDay(sessions: Session[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of sessions) m.set(dayKey(s.start), (m.get(dayKey(s.start)) ?? 0) + (s.end - s.start) / 60_000);
  return m;
}

/** Days in a row (ending today, or yesterday if today has nothing yet) with at least `min` minutes. */
export function streak(sessions: Session[], now: number, min = 5): number {
  const byDay = minutesByDay(sessions);
  const d = new Date(now);
  if ((byDay.get(dayKey(d.getTime())) ?? 0) < min) d.setDate(d.getDate() - 1);
  let n = 0;
  while ((byDay.get(dayKey(d.getTime())) ?? 0) >= min) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

/** Last `days` days, oldest first, with minutes. */
export function lastDays(sessions: Session[], now: number, days = 7): Array<{ key: string; date: Date; minutes: number }> {
  const byDay = minutesByDay(sessions);
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - i);
    out.push({ key: dayKey(d.getTime()), date: d, minutes: byDay.get(dayKey(d.getTime())) ?? 0 });
  }
  return out;
}
