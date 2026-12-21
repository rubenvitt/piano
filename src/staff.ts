import type { Clef } from './exercises';

// Diatonic step of each pitch class when spelled with sharps / flats.
const SHARP_STEP = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const FLAT_STEP = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];
const BLACK = [1, 3, 6, 8, 10];

/** Diatonic position (C0 = 0, D0 = 1, ...). */
function diatonic(midi: number, spelling: 'sharp' | 'flat'): number {
  const pc = midi % 12;
  const oct = Math.floor(midi / 12) - 1;
  return oct * 7 + (spelling === 'sharp' ? SHARP_STEP : FLAT_STEP)[pc];
}

// bottom line: E4 (treble) / G2 (bass)
const BOTTOM_LINE: Record<Clef, number> = { treble: 4 * 7 + 2, bass: 2 * 7 + 4 };

/** SVG of a single whole note on a five-line staff. */
export function staffSvg(midi: number, clef: Clef, spelling: 'sharp' | 'flat', state: 'idle' | 'ok' | 'wrong' = 'idle'): string {
  const gap = 14;
  const top = 70;
  const width = 300;
  const pos = diatonic(midi, spelling) - BOTTOM_LINE[clef]; // 0 = bottom line, 2 = next line...
  const yOf = (p: number) => top + 4 * gap - (p * gap) / 2;
  const y = yOf(pos);
  const x = 190;
  const lines = [0, 1, 2, 3, 4].map((i) => `<line x1="20" x2="${width - 20}" y1="${top + i * gap}" y2="${top + i * gap}" />`).join('');
  const ledgers: string[] = [];
  for (let p = -2; p >= pos; p -= 2) ledgers.push(`<line class="ledger" x1="${x - 17}" x2="${x + 17}" y1="${yOf(p)}" y2="${yOf(p)}" />`);
  for (let p = 10; p <= pos; p += 2) ledgers.push(`<line class="ledger" x1="${x - 17}" x2="${x + 17}" y1="${yOf(p)}" y2="${yOf(p)}" />`);
  const acc = BLACK.includes(midi % 12) ? `<text class="acc" x="${x - 34}" y="${y + 8}">${spelling === 'sharp' ? '♯' : '♭'}</text>` : '';
  const clefGlyph =
    clef === 'treble'
      ? `<text class="clef" x="26" y="${top + 4 * gap + 12}" font-size="${gap * 6.4}">𝄞</text>`
      : `<text class="clef" x="28" y="${top + 3 * gap + 2}" font-size="${gap * 3.4}">𝄢</text>`;
  return `<svg class="staff ${state}" viewBox="0 0 ${width} 220" role="img" aria-label="Note im ${clef === 'treble' ? 'Violin' : 'Bass'}schlüssel">
    <g class="lines">${lines}</g>${clefGlyph}${ledgers.join('')}${acc}
    <ellipse class="head" cx="${x}" cy="${y}" rx="11" ry="7.6" transform="rotate(-20 ${x} ${y})" />
    <ellipse class="hole" cx="${x}" cy="${y}" rx="5.4" ry="3.6" transform="rotate(35 ${x} ${y})" />
  </svg>`;
}
