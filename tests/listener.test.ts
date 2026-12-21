import { describe, expect, it } from 'vitest';
import { NoteTracker } from '../src/listener';

const SR = 48000;
/** Renders struck piano-like notes; each keeps ringing under the next one. */
function render(notes: number[], gap = 0.5, decay = 2): Float32Array {
  const total = Math.floor(SR * (1 + notes.length * gap + 2));
  const out = new Float32Array(total);
  notes.forEach((m, k) => {
    const f = 440 * 2 ** ((m - 69) / 12);
    const start = Math.floor(SR * (1 + k * gap));
    const end = k + 1 < notes.length ? Math.floor(SR * (1 + (k + 1) * gap)) : total; // damper on next strike
    for (let i = start; i < end; i++) {
      const t = (i - start) / SR;
      let v = 0;
      [1, 0.7, 0.5, 0.3, 0.2].forEach((a, j) => {
        const n = j + 1;
        v += a * Math.sin(2 * Math.PI * f * n * Math.sqrt(1 + 0.0003 * n * n) * t);
      });
      out[i] += v * Math.exp(-t * decay) * 0.15 * Math.min(1, t * 400);
    }
  });
  return out;
}

function run(signal: Float32Array, hopMs = 16.7): number[] {
  const tr = new NoteTracker(SR);
  const notes: number[] = [];
  const hop = Math.round((SR * hopMs) / 1000);
  for (let end = 4096; end <= signal.length; end += hop) {
    const f = tr.process(signal.subarray(end - 4096, end), (end / SR) * 1000);
    if (f.note !== null) notes.push(f.note);
  }
  return notes;
}

describe('NoteTracker', () => {
  it('follows a scale without extra notes', () => {
    const scale = [60, 62, 64, 65, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62, 60];
    expect(run(render(scale, 0.45, 3))).toEqual(scale);
  });
  it('counts repeated strikes of the same key', () => {
    expect(run(render([60, 60, 60, 60, 64, 64]))).toEqual([60, 60, 60, 60, 64, 64]);
  });
  it('stays quiet on silence', () => {
    expect(run(new Float32Array(SR * 2))).toEqual([]);
  });
});

describe('NoteTracker at low frame rates', () => {
  for (const hop of [33, 50]) {
    it(`counts repeats at ${hop} ms per frame`, () => {
      expect(run(render([60, 60, 60, 60, 64, 64]), hop)).toEqual([60, 60, 60, 60, 64, 64]);
    });
  }
});
