export const LOWEST_NOTE = 21; // A0
export const HIGHEST_NOTE = 108; // C8

const NAMES_SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const NAMES_DE = ['C', 'Cis', 'D', 'Dis', 'E', 'F', 'Fis', 'G', 'Gis', 'A', 'Ais', 'H'];

export type NoteNaming = 'international' | 'german';

export function isBlack(midi: number): boolean {
  return [1, 3, 6, 8, 10].includes(((midi % 12) + 12) % 12);
}

export function octaveOf(midi: number): number {
  return Math.floor(midi / 12) - 1;
}

export function noteName(midi: number, naming: NoteNaming = 'international', withOctave = true): string {
  const pc = ((midi % 12) + 12) % 12;
  const name = (naming === 'german' ? NAMES_DE : NAMES_SHARP)[pc];
  return withOctave ? `${name}${octaveOf(midi)}` : name;
}

export function frequency(midi: number, a4 = 440): number {
  return a4 * Math.pow(2, (midi - 69) / 12);
}

/** All MIDI notes of an 88-key piano. */
export function pianoRange(): number[] {
  const out: number[] = [];
  for (let n = LOWEST_NOTE; n <= HIGHEST_NOTE; n++) out.push(n);
  return out;
}

/**
 * Computer keyboard layout (two rows, like a DAW): the home row plays white keys,
 * the row above plays black keys. Offsets are semitones from the base C.
 * Uses KeyboardEvent.code so it works on QWERTY, QWERTZ and AZERTY alike.
 */
export const KEY_CODE_OFFSETS: Record<string, number> = {
  KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7,
  KeyY: 8, KeyZ: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14,
  KeyP: 15, Semicolon: 16, Quote: 17, BracketRight: 18, Backslash: 19,
};

/** Printable label for a key code on the user's layout (falls back to the US letter). */
export function labelForCode(code: string, layoutMap?: Map<string, string>): string {
  const fromLayout = layoutMap?.get(code);
  if (fromLayout) return fromLayout.toUpperCase();
  if (code.startsWith('Key')) return code.slice(3);
  return ({ Semicolon: ';', Quote: "'", BracketRight: ']', Backslash: '\\' } as Record<string, string>)[code] ?? code;
}

export function clampBaseNote(base: number): number {
  // keep the full two-row range (base .. base+19) on the piano
  return Math.max(LOWEST_NOTE + 3, Math.min(HIGHEST_NOTE - 19, base));
}

/** Hue per pitch class, walking the circle of fifths so neighbouring keys differ. */
export function hueFor(midi: number): number {
  const pc = ((midi % 12) + 12) % 12;
  return ((pc * 7) % 12) * 30;
}
