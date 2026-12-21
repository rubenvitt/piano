import { describe, expect, it } from 'vitest';
import { evenness, matches, nextReadingTask, READING_LEVELS, scaleNotes, tempo } from '../src/exercises';
import { isBlack } from '../src/notes';

describe('reading', () => {
  it('stays in range and avoids black keys on easy levels', () => {
    let prev: number | null = null;
    for (let i = 0; i < 200; i++) {
      const t = nextReadingTask(READING_LEVELS[0], prev);
      expect(t.midi).toBeGreaterThanOrEqual(60);
      expect(t.midi).toBeLessThanOrEqual(72);
      expect(isBlack(t.midi)).toBe(false);
      expect(t.midi).not.toBe(prev);
      prev = t.midi;
    }
  });
  it('matches with or without octave', () => {
    expect(matches(60, 72, false)).toBe(true);
    expect(matches(60, 72, true)).toBe(false);
  });
});

describe('scales', () => {
  it('builds C major up and down', () => {
    expect(scaleNotes(60, 'major')).toEqual([60, 62, 64, 65, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62, 60]);
  });
  it('builds A harmonic minor', () => {
    expect(scaleNotes(57, 'harmonic').slice(0, 8)).toEqual([57, 59, 60, 62, 64, 65, 68, 69]);
  });
  it('rates evenness and tempo', () => {
    expect(evenness([0, 500, 1000, 1500, 2000])).toBe(100);
    expect(evenness([0, 200, 1000, 1100, 2000])!).toBeLessThan(60);
    expect(tempo([0, 500, 1000])).toBe(120);
  });
});
