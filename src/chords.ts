import { noteName, type NoteNaming } from './notes';

const TEMPLATES: Array<[string, number[]]> = [
  ['', [0, 4, 7]],
  ['m', [0, 3, 7]],
  ['°', [0, 3, 6]],
  ['+', [0, 4, 8]],
  ['sus2', [0, 2, 7]],
  ['sus4', [0, 5, 7]],
  ['7', [0, 4, 7, 10]],
  ['maj7', [0, 4, 7, 11]],
  ['m7', [0, 3, 7, 10]],
  ['m7♭5', [0, 3, 6, 10]],
  ['°7', [0, 3, 6, 9]],
  ['6', [0, 4, 7, 9]],
  ['m6', [0, 3, 7, 9]],
  ['add9', [0, 2, 4, 7]],
  ['7 (ohne 5)', [0, 4, 10]],
  ['maj7 (ohne 5)', [0, 4, 11]],
  ['5', [0, 7]],
];

const INTERVALS = ['Prim', 'kleine Sekunde', 'große Sekunde', 'kleine Terz', 'große Terz', 'Quarte', 'Tritonus', 'Quinte', 'kleine Sexte', 'große Sexte', 'kleine Septime', 'große Septime', 'Oktave'];

/** Names the chord formed by the held notes, e.g. "C", "Am/E", "G7". */
export function detectChord(notes: number[], naming: NoteNaming = 'international'): string | null {
  if (notes.length < 2) return null;
  const sorted = [...notes].sort((a, b) => a - b);
  const bass = sorted[0];
  const pcs = [...new Set(sorted.map((n) => n % 12))];
  if (pcs.length === 1) return sorted.length > 1 ? 'Oktave' : null;
  if (pcs.length === 2 && sorted.length === 2) {
    const iv = sorted[1] - sorted[0];
    if (iv !== 7) return iv <= 12 ? INTERVALS[iv] : `${INTERVALS[iv % 12] ?? ''} (+Okt.)`;
  }
  for (const [suffix, shape] of TEMPLATES) {
    if (shape.length !== pcs.length) continue;
    for (const root of pcs) {
      const rel = pcs.map((p) => (p - root + 12) % 12).sort((a, b) => a - b);
      if (rel.every((v, i) => v === shape[i])) {
        const rootName = noteName(root, naming, false);
        const slash = bass % 12 !== root ? `/${noteName(bass, naming, false)}` : '';
        return `${rootName}${suffix}${slash}`;
      }
    }
  }
  return null;
}
