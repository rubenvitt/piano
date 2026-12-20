import { describe, expect, it } from 'vitest';
import { clampBaseNote, frequency, isBlack, noteName, pianoRange, hueFor } from '../src/notes';

describe('notes', () => {
  it('has 88 keys from A0 to C8', () => {
    const r = pianoRange();
    expect(r.length).toBe(88);
    expect(noteName(r[0])).toBe('A0');
    expect(noteName(r[87])).toBe('C8');
    expect(r.filter((n) => !isBlack(n)).length).toBe(52);
  });
  it('computes concert pitch', () => {
    expect(frequency(69)).toBeCloseTo(440);
    expect(frequency(60)).toBeCloseTo(261.6256, 3);
  });
  it('names notes in German', () => {
    expect(noteName(71, 'german')).toBe('H4');
    expect(noteName(61, 'german', false)).toBe('Cis');
  });
  it('keeps the computer keyboard range on the piano', () => {
    expect(clampBaseNote(0)).toBe(24);
    expect(clampBaseNote(200)).toBe(89);
  });
  it('gives distinct hues per pitch class', () => {
    expect(new Set(Array.from({ length: 12 }, (_, i) => hueFor(60 + i))).size).toBe(12);
  });
});
