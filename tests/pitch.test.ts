import { describe, expect, it } from 'vitest';
import { detectPitch, freqToMidi } from '../src/pitch';

const SR = 44100;
function piano(freq: number, len = 4096): Float32Array {
  const b = new Float32Array(len);
  // piano-like: strong 2nd/3rd partials, slight inharmonicity
  const partials = [1, 0.8, 0.6, 0.35, 0.25, 0.15];
  for (let i = 0; i < len; i++) {
    let v = 0;
    partials.forEach((a, k) => {
      const n = k + 1;
      v += a * Math.sin((2 * Math.PI * freq * n * Math.sqrt(1 + 0.0003 * n * n) * i) / SR);
    });
    b[i] = v * 0.2;
  }
  return b;
}

describe('detectPitch', () => {
  for (const midi of [36, 48, 57, 60, 64, 69, 76, 84, 96]) {
    it(`finds MIDI ${midi}`, () => {
      const f = 440 * 2 ** ((midi - 69) / 12);
      const r = detectPitch(piano(f), SR)!;
      expect(Math.round(freqToMidi(r.freq))).toBe(midi);
      expect(r.clarity).toBeGreaterThan(0.85);
    });
  }
  it('reports low clarity for noise', () => {
    const b = new Float32Array(4096).map(() => Math.random() * 2 - 1);
    expect(detectPitch(b, SR)!.clarity).toBeLessThan(0.6);
  });
});
