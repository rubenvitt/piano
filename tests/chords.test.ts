import { describe, expect, it } from 'vitest';
import { detectChord } from '../src/chords';

describe('detectChord', () => {
  it('finds triads and inversions', () => {
    expect(detectChord([60, 64, 67])).toBe('C');
    expect(detectChord([57, 60, 64])).toBe('Am');
    expect(detectChord([64, 69, 72])).toBe('Am/E');
  });
  it('finds sevenths', () => {
    expect(detectChord([55, 59, 62, 65])).toBe('G7');
    expect(detectChord([60, 64, 67, 71])).toBe('Cmaj7');
  });
  it('names intervals', () => {
    expect(detectChord([60, 64])).toBe('große Terz');
    expect(detectChord([60, 67])).toBe('C5');
  });
  it('uses German names', () => {
    expect(detectChord([59, 62, 66], 'german')).toBe('Hm');
  });
  it('ignores single notes', () => {
    expect(detectChord([60])).toBeNull();
  });
});
