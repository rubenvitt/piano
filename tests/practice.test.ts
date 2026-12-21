import { describe, expect, it } from 'vitest';
import { PracticeTracker, streak, type Session } from '../src/practice';

describe('PracticeTracker', () => {
  it('starts after a few notes and ends after silence', () => {
    const done: Session[] = [];
    const t = new PracticeTracker((s) => done.push(s));
    t.note(0);
    t.note(1000);
    t.note(2000);
    expect(t.isActive()).toBe(false);
    t.note(3000);
    expect(t.isActive()).toBe(true);
    for (let s = 4; s < 300; s += 5) t.note(s * 1000);
    t.tick(299_000 + 91_000);
    expect(t.isActive()).toBe(false);
    expect(done).toHaveLength(1);
    expect(done[0].start).toBe(0);
    expect(done[0].end).toBe(299_000);
  });
  it('ignores single stray notes', () => {
    const done: Session[] = [];
    const t = new PracticeTracker((s) => done.push(s));
    t.note(0);
    t.note(30_000);
    t.note(60_000);
    t.note(90_000);
    expect(t.isActive()).toBe(false);
  });
  it('drops sessions shorter than 10 seconds', () => {
    const done: Session[] = [];
    const t = new PracticeTracker((s) => done.push(s));
    [0, 500, 1000, 1500].forEach((x) => t.note(x));
    t.tick(200_000);
    expect(done).toHaveLength(0);
  });
});

describe('streak', () => {
  const day = 86_400_000;
  const base = new Date(2026, 11, 21, 18).getTime();
  const s = (daysAgo: number, min: number): Session => ({ start: base - daysAgo * day, end: base - daysAgo * day + min * 60_000, notes: 100 });
  it('counts consecutive days', () => {
    expect(streak([s(0, 10), s(1, 20), s(2, 6), s(4, 30)], base)).toBe(3);
  });
  it('keeps yesterday’s streak alive before practising today', () => {
    expect(streak([s(1, 20), s(2, 20)], base)).toBe(2);
  });
});
