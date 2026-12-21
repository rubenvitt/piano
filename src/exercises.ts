import { isBlack } from './notes';

export type Clef = 'treble' | 'bass';

export interface ReadingLevel {
  id: string;
  name: string;
  clefs: Clef[];
  /** inclusive MIDI ranges per clef */
  range: Record<Clef, [number, number]>;
  accidentals: boolean;
}

export const READING_LEVELS: ReadingLevel[] = [
  { id: 'start', name: 'Einstieg · Violinschlüssel', clefs: ['treble'], range: { treble: [60, 72], bass: [48, 60] }, accidentals: false },
  { id: 'bass', name: 'Einstieg · Bassschlüssel', clefs: ['bass'], range: { treble: [60, 72], bass: [48, 60] }, accidentals: false },
  { id: 'both', name: 'Beide Schlüssel', clefs: ['treble', 'bass'], range: { treble: [60, 79], bass: [41, 60] }, accidentals: false },
  { id: 'ledger', name: 'Mit Hilfslinien', clefs: ['treble', 'bass'], range: { treble: [55, 84], bass: [36, 64] }, accidentals: false },
  { id: 'sharp', name: 'Mit Vorzeichen', clefs: ['treble', 'bass'], range: { treble: [57, 81], bass: [40, 62] }, accidentals: true },
];

export interface ReadingTask {
  midi: number;
  clef: Clef;
  /** spell black keys as sharp or flat */
  spelling: 'sharp' | 'flat';
}

export function nextReadingTask(level: ReadingLevel, prev: number | null, rnd = Math.random): ReadingTask {
  for (let tries = 0; tries < 50; tries++) {
    const clef = level.clefs[Math.floor(rnd() * level.clefs.length)];
    const [lo, hi] = level.range[clef];
    const midi = lo + Math.floor(rnd() * (hi - lo + 1));
    if (midi === prev) continue;
    if (!level.accidentals && isBlack(midi)) continue;
    return { midi, clef, spelling: rnd() < 0.5 ? 'sharp' : 'flat' };
  }
  return { midi: level.range[level.clefs[0]][0], clef: level.clefs[0], spelling: 'sharp' };
}

export function matches(target: number, played: number, octaveStrict: boolean): boolean {
  return octaveStrict ? target === played : (target - played) % 12 === 0;
}

// ---------- scales ----------
const MAJOR = [0, 2, 4, 5, 7, 9, 11, 12];
const NATURAL_MINOR = [0, 2, 3, 5, 7, 8, 10, 12];
const HARMONIC_MINOR = [0, 2, 3, 5, 7, 8, 11, 12];

export type ScaleKind = 'major' | 'minor' | 'harmonic';
export const SCALE_KINDS: Record<ScaleKind, { name: string; steps: number[] }> = {
  major: { name: 'Dur', steps: MAJOR },
  minor: { name: 'Moll (natürlich)', steps: NATURAL_MINOR },
  harmonic: { name: 'Moll (harmonisch)', steps: HARMONIC_MINOR },
};

/** One octave up and back down from `root`. */
export function scaleNotes(root: number, kind: ScaleKind, octaves = 1): number[] {
  const steps = SCALE_KINDS[kind].steps;
  const up: number[] = [];
  for (let o = 0; o < octaves; o++) for (const s of steps.slice(0, 7)) up.push(root + o * 12 + s);
  up.push(root + octaves * 12);
  const down = [...up].reverse().slice(1);
  return [...up, ...down];
}

/**
 * Evenness of a run from its note onset times: 100 = perfectly even,
 * based on the coefficient of variation of the gaps between notes.
 */
export function evenness(onsets: number[]): number | null {
  if (onsets.length < 4) return null;
  const gaps = onsets.slice(1).map((t, i) => t - onsets[i]);
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  if (mean <= 0) return null;
  const sd = Math.sqrt(gaps.reduce((a, g) => a + (g - mean) ** 2, 0) / gaps.length);
  return Math.max(0, Math.round(100 * (1 - sd / mean)));
}

/** Tempo in notes per minute from onsets. */
export function tempo(onsets: number[]): number | null {
  if (onsets.length < 2) return null;
  return Math.round((60_000 * (onsets.length - 1)) / (onsets[onsets.length - 1] - onsets[0]));
}
