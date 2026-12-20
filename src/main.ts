import './style.css';
import { PianoSynth } from './audio';
import { detectChord } from './chords';
import { Keyboard } from './keyboard';
import { connectMidi } from './midi';
import { clampBaseNote, KEY_CODE_OFFSETS, labelForCode, noteName, type NoteNaming } from './notes';
import { Recorder, type RecEvent } from './recorder';
import { Visualizer } from './visualizer';

type Labels = 'c' | 'all' | 'none';
interface Settings {
  volume: number;
  reverb: number;
  base: number;
  naming: NoteNaming;
  labels: Labels;
}

const STORE = 'piano.settings.v1';
const defaults: Settings = { volume: 0.8, reverb: 0.28, base: 60, naming: 'german', labels: 'c' };
const settings: Settings = { ...defaults, ...JSON.parse(localStorage.getItem(STORE) ?? '{}') };
const save = () => localStorage.setItem(STORE, JSON.stringify(settings));

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

let synth: PianoSynth | null = null;
const ensureAudio = async (): Promise<PianoSynth> => {
  if (!synth) {
    synth = new PianoSynth();
    synth.setVolume(settings.volume);
    synth.setReverb(settings.reverb);
  }
  await synth.resume();
  $('#start').classList.add('gone');
  return synth;
};

const held = new Set<number>();
const recorder = new Recorder();
let sustain = false;

const keyboard = new Keyboard({
  onPress: (m, v) => press(m, v),
  onRelease: (m) => release(m),
});
$('#keyboard').appendChild(keyboard.el);
const viz = new Visualizer($<HTMLCanvasElement>('#viz'), (m) => keyboard.keyRect(m));

function press(midi: number, velocity: number, record = true): void {
  void ensureAudio().then((s) => s.noteOn(midi, velocity));
  held.add(midi);
  keyboard.light(midi, true);
  viz.noteOn(midi, velocity);
  if (record) recorder.push({ type: 'on', midi, velocity });
  updateReadout();
}

function release(midi: number, record = true): void {
  synth?.noteOff(midi);
  held.delete(midi);
  keyboard.light(midi, false);
  viz.noteOff(midi);
  if (record) recorder.push({ type: 'off', midi });
  updateReadout();
}

function setSustain(on: boolean, record = true): void {
  sustain = on;
  synth?.setSustain(on);
  $('#sustain').setAttribute('aria-pressed', String(on));
  if (record) recorder.push({ type: 'sustain', on });
}

function updateReadout(): void {
  const notes = [...held].sort((a, b) => a - b);
  const chord = detectChord(notes, settings.naming);
  $('#chord').textContent = chord ?? (notes.length === 1 ? noteName(notes[0], settings.naming) : ' ');
  $('#notes').textContent = notes.length > 1 ? notes.map((n) => noteName(n, settings.naming)).join(' · ') : ' ';
}

// ---------- computer keyboard ----------
let layoutMap: Map<string, string> | undefined;
type LayoutNavigator = Navigator & { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } };
(navigator as LayoutNavigator).keyboard?.getLayoutMap().then((m) => {
  layoutMap = m;
  refreshHints();
}).catch(() => {});

function refreshHints(): void {
  const hints = new Map<number, string>();
  for (const [code, off] of Object.entries(KEY_CODE_OFFSETS)) {
    if (code === 'KeyZ' && layoutMap?.get('KeyZ')?.toLowerCase() !== 'y') continue; // QWERTZ only
    if (code === 'KeyY' && layoutMap?.get('KeyY')?.toLowerCase() === 'z') continue;
    hints.set(settings.base + off, labelForCode(code, layoutMap));
  }
  keyboard.setHints(hints);
  $('#octave').textContent = noteName(settings.base, settings.naming);
}

const codeHeld = new Map<string, number>();
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if ((e.target as HTMLElement).closest('input, select, textarea')) return;
  if (e.code === 'Space') {
    e.preventDefault();
    if (!e.repeat) setSustain(true);
    return;
  }
  if (e.code === 'KeyX' || e.code === 'ArrowRight') return shiftOctave(1);
  if (e.code === 'ArrowLeft' || e.code === 'KeyQ') return shiftOctave(-1);
  if (e.repeat) return;
  const off = KEY_CODE_OFFSETS[e.code];
  if (off === undefined) return;
  e.preventDefault();
  const midi = settings.base + off;
  codeHeld.set(e.code, midi);
  press(midi, e.shiftKey ? 0.95 : 0.7);
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') return setSustain(false);
  const midi = codeHeld.get(e.code);
  if (midi === undefined) return;
  codeHeld.delete(e.code);
  release(midi);
});
window.addEventListener('blur', () => {
  for (const [code, midi] of codeHeld) {
    codeHeld.delete(code);
    release(midi);
  }
  if (sustain) setSustain(false);
});

function shiftOctave(dir: number): void {
  for (const [code, midi] of codeHeld) {
    codeHeld.delete(code);
    release(midi);
  }
  settings.base = clampBaseNote(settings.base + dir * 12);
  save();
  refreshHints();
  keyboard.scrollToNote(settings.base);
}

// ---------- controls ----------
$('#oct-down').addEventListener('click', () => shiftOctave(-1));
$('#oct-up').addEventListener('click', () => shiftOctave(1));
const sustainBtn = $('#sustain');
sustainBtn.addEventListener('pointerdown', () => setSustain(!sustain));

const volume = $<HTMLInputElement>('#volume');
volume.value = String(settings.volume);
volume.addEventListener('input', () => {
  settings.volume = Number(volume.value);
  synth?.setVolume(settings.volume);
  save();
});
const reverb = $<HTMLInputElement>('#reverb');
reverb.value = String(settings.reverb);
reverb.addEventListener('input', () => {
  settings.reverb = Number(reverb.value);
  synth?.setReverb(settings.reverb);
  save();
});
const labels = $<HTMLSelectElement>('#labels');
labels.value = settings.labels;
const naming = $<HTMLSelectElement>('#naming');
naming.value = settings.naming;
const applyLabels = () => {
  settings.labels = labels.value as Labels;
  settings.naming = naming.value as NoteNaming;
  keyboard.setNaming(settings.naming, settings.labels);
  refreshHints();
  updateReadout();
  save();
};
labels.addEventListener('change', applyLabels);
naming.addEventListener('change', applyLabels);
applyLabels();

$('#start').addEventListener('click', () => void ensureAudio());

// ---------- recorder ----------
const recBtn = $('#rec');
const playBtn = $<HTMLButtonElement>('#play');
let playing = false;
recBtn.addEventListener('click', () => {
  if (recorder.recording) {
    recorder.stop();
    recBtn.setAttribute('aria-pressed', 'false');
    playBtn.disabled = !recorder.hasTake;
  } else {
    stopPlayback();
    recorder.start();
    recBtn.setAttribute('aria-pressed', 'true');
  }
});
function stopPlayback(): void {
  recorder.cancel();
  playing = false;
  playBtn.setAttribute('aria-pressed', 'false');
  for (const m of [...held]) release(m, false);
  if (sustain) setSustain(false, false);
}
playBtn.addEventListener('click', async () => {
  if (playing) return stopPlayback();
  if (recorder.recording) recBtn.click();
  await ensureAudio();
  playing = true;
  playBtn.setAttribute('aria-pressed', 'true');
  recorder.play(
    (e: RecEvent) => {
      if (e.type === 'on') press(e.midi, e.velocity, false);
      else if (e.type === 'off') release(e.midi, false);
      else setSustain(e.on, false);
    },
    stopPlayback,
  );
});

// ---------- MIDI ----------
void connectMidi({
  onNoteOn: (m, v) => press(m, v),
  onNoteOff: (m) => release(m),
  onSustain: (on) => setSustain(on),
  onDevices: (names) => {
    const el = $('#midi');
    el.textContent = names.length ? names.join(', ') : 'Kein MIDI-Gerät';
    el.classList.toggle('on', names.length > 0);
  },
}).then((ok) => {
  if (!ok) $('#midi').textContent = 'MIDI nicht verfügbar';
});

// start centred on the playing octave
requestAnimationFrame(() => {
  refreshHints();
  keyboard.scrollToNote(settings.base, false);
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
}
