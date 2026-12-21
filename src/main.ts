import './style.css';
import { PianoSynth } from './audio';
import { evenness, matches, nextReadingTask, READING_LEVELS, scaleNotes, SCALE_KINDS, tempo, type ReadingTask, type ScaleKind } from './exercises';
import { MicListener } from './listener';
import { Metronome } from './metronome';
import { connectMidi } from './midi';
import { detectChord } from './chords';
import { noteName } from './notes';
import { dayKey, lastDays, PracticeTracker, streak, type Session } from './practice';
import { staffSvg } from './staff';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const load = <T,>(key: string, fallback: T): T => {
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(key) ?? '{}') };
  } catch {
    return fallback;
  }
};
const store = (key: string, v: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* private mode */
  }
};

// ---------- persistent state ----------
interface Settings {
  goal: number;
  level: string;
  octaveStrict: boolean;
  scaleRoot: number;
  scaleKind: ScaleKind;
  bpm: number;
  metre: number;
  midiSound: boolean;
  volume: number;
  mic: boolean;
}
const settings = load<Settings>('piano.settings.v2', {
  goal: 20, level: 'start', octaveStrict: false, scaleRoot: 60, scaleKind: 'major', bpm: 80, metre: 4, midiSound: true, volume: 0.8, mic: false,
});
const saveSettings = () => store('piano.settings.v2', settings);

let sessions: Session[] = [];
try {
  sessions = JSON.parse(localStorage.getItem('piano.sessions.v1') ?? '[]');
} catch {
  sessions = [];
}
const bestTempo = load<Record<string, number>>('piano.scaleBest.v1', {});
const notesPerDay = load<Record<string, number>>('piano.notes.v1', {});

// ---------- audio ----------
let synth: PianoSynth | null = null;
const audio = async (): Promise<PianoSynth> => {
  synth ??= new PianoSynth();
  synth.setVolume(settings.volume);
  await synth.resume();
  return synth;
};
window.addEventListener('pointerdown', () => void audio(), { once: true });

// ---------- practice tracking ----------
const tracker = new PracticeTracker((s) => {
  sessions.push(s);
  store('piano.sessions.v1', sessions);
  renderToday();
});
window.addEventListener('pagehide', () => tracker.finish());
setInterval(() => {
  tracker.tick(Date.now());
  renderToday();
}, 1000);

// ---------- note input (mic + MIDI) ----------
let source: 'mic' | 'midi' = 'mic';
function onNote(midi: number, from: 'mic' | 'midi'): void {
  source = from;
  const now = Date.now();
  tracker.note(now);
  const k = dayKey(now);
  notesPerDay[k] = (notesPerDay[k] ?? 0) + 1;
  store('piano.notes.v1', notesPerDay);
  $('live-note').textContent = noteName(midi, 'german');
  reading.onNote(midi);
  scales.onNote(midi, now);
}

const mic = new MicListener((f) => {
  $('meter-fill').style.transform = `scaleX(${f.level})`;
  if (f.note !== null) onNote(f.note, 'mic');
  else if (f.midi !== null && source === 'mic') $('live-note').textContent = noteName(f.midi, 'german');
});
const micBtn = $('mic');
async function setMic(on: boolean): Promise<void> {
  if (on) {
    try {
      await mic.start();
    } catch {
      $('status-sub').textContent = 'Kein Zugriff auf das Mikrofon. Erlaube es in den Browser-Einstellungen.';
      on = false;
    }
  } else mic.stop();
  micBtn.setAttribute('aria-pressed', String(on));
  micBtn.textContent = on ? 'Hört zu' : 'Mikrofon';
  settings.mic = on;
  saveSettings();
  renderToday();
}
micBtn.addEventListener('click', () => void setMic(!mic.active));
if (settings.mic) {
  // browsers only grant the mic again without a prompt if permission is stored
  navigator.permissions?.query({ name: 'microphone' as PermissionName }).then((p) => {
    if (p.state === 'granted') void setMic(true);
  }).catch(() => {});
}

let midiDevices: string[] = [];
const heldMidi = new Set<number>();
const showHeld = () => {
  const chord = detectChord([...heldMidi], 'german');
  if (chord) $('live-note').textContent = chord;
};
void connectMidi({
  onNoteOn: (m, v) => {
    if (settings.midiSound) void audio().then((s) => s.noteOn(m, v));
    heldMidi.add(m);
    onNote(m, 'midi');
    showHeld();
    $('meter-fill').style.transform = `scaleX(${v})`;
  },
  onNoteOff: (m) => {
    heldMidi.delete(m);
    synth?.noteOff(m);
  },
  onSustain: (on) => synth?.setSustain(on),
  onDevices: (names) => {
    midiDevices = names;
    $('midi').textContent = names.length ? names[0] : 'Kein MIDI';
    $('midi').classList.toggle('on', names.length > 0);
    renderToday();
  },
}).then((ok) => {
  if (!ok) $('midi').textContent = 'MIDI n. v.';
});

// ---------- tabs ----------
const tabs = document.querySelectorAll<HTMLButtonElement>('[role=tab]');
function show(view: string): void {
  tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.view === view)));
  document.querySelectorAll<HTMLElement>('.view').forEach((v) => (v.hidden = v.id !== `view-${view}`));
  if (location.hash.slice(1) !== view) history.replaceState(null, '', `#${view}`);
}
tabs.forEach((t) => t.addEventListener('click', () => show(t.dataset.view!)));
show(['today', 'reading', 'scales', 'metro'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'today');

// ---------- Heute ----------
const fmt = (min: number) => (min < 1 && min > 0 ? '<1' : String(Math.round(min)));
function renderToday(): void {
  const now = Date.now();
  const all = tracker.current ? [...sessions, { ...tracker.current }] : sessions;
  const days = lastDays(all, now, 7);
  const today = days[days.length - 1].minutes;
  $('today-min').textContent = fmt(today);
  $('goal-label').textContent = String(settings.goal);
  const ring = $<HTMLElement>('ring') as unknown as SVGCircleElement;
  const c = 2 * Math.PI * 52;
  ring.style.strokeDasharray = `${c}`;
  ring.style.strokeDashoffset = `${c * (1 - Math.min(1, today / settings.goal))}`;
  ring.classList.toggle('done', today >= settings.goal);
  ring.classList.toggle('empty', today <= 0);
  $('streak').textContent = String(streak(all, now));
  $('week-total').textContent = fmt(days.reduce((a, d) => a + d.minutes, 0));
  $('notes-today').textContent = String(notesPerDay[dayKey(now)] ?? 0);

  const max = Math.max(settings.goal, ...days.map((d) => d.minutes));
  $('bars').innerHTML = days
    .map((d, i) => {
      const h = (d.minutes / max) * 100;
      const label = i === days.length - 1 ? 'Heute' : d.date.toLocaleDateString('de-DE', { weekday: 'short' });
      return `<div class="bar-col"><div class="bar-track"><div class="goal-line" style="bottom:${(settings.goal / max) * 100}%"></div><div class="bar-fill${d.minutes >= settings.goal ? ' met' : ''}" style="height:${h}%"></div></div><div class="bar-val">${fmt(d.minutes)}</div><div class="bar-lbl">${label}</div></div>`;
    })
    .join('');

  const dot = $('status-dot');
  const listening = mic.active || midiDevices.length > 0;
  if (tracker.current) {
    const secs = Math.floor((now - tracker.current.start) / 1000);
    $('status-title').textContent = `Du übst gerade · ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
    $('status-sub').textContent = `${tracker.current.notes} Töne bisher. Nach 90 Sekunden Pause wird die Einheit gespeichert.`;
    dot.className = 'status-dot live';
  } else if (listening) {
    $('status-title').textContent = 'Bereit, hört zu';
    $('status-sub').textContent = 'Fang einfach an zu spielen. Die Übezeit startet nach ein paar Tönen von allein.';
    dot.className = 'status-dot ready';
  } else {
    $('status-title').textContent = 'Wartet auf dein Spiel';
    $('status-sub').textContent = 'Schalte oben das Mikrofon ein oder steck ein MIDI-Keyboard an. Die Übezeit läuft dann von allein.';
    dot.className = 'status-dot';
  }
}
const goalSel = $<HTMLSelectElement>('goal');
goalSel.value = String(settings.goal);
goalSel.addEventListener('change', () => {
  settings.goal = Number(goalSel.value);
  saveSettings();
  renderToday();
});
renderToday();

// ---------- Notenlesen ----------
const reading = (() => {
  const levelSel = $<HTMLSelectElement>('level');
  levelSel.innerHTML = READING_LEVELS.map((l) => `<option value="${l.id}">${l.name}</option>`).join('');
  levelSel.value = settings.level;
  const strict = $<HTMLInputElement>('octave-strict');
  strict.checked = settings.octaveStrict;
  let task: ReadingTask | null = null;
  let shownAt = 0;
  let locked = false;
  let correct = 0;
  let wrong = 0;
  let run = 0;
  const times: number[] = [];
  const level = () => READING_LEVELS.find((l) => l.id === settings.level) ?? READING_LEVELS[0];

  function next(): void {
    task = nextReadingTask(level(), task?.midi ?? null);
    $('staff').innerHTML = staffSvg(task.midi, task.clef, task.spelling);
    $('reading-feedback').textContent = 'Spiel die Note auf deinem Klavier';
    $('reading-feedback').className = 'feedback';
    shownAt = performance.now();
    locked = false;
  }
  function stats(): void {
    $('r-correct').textContent = String(correct);
    $('r-wrong').textContent = String(wrong);
    $('r-run').textContent = String(run);
    const recent = times.slice(-10);
    $('r-time').textContent = recent.length ? (recent.reduce((a, b) => a + b, 0) / recent.length / 1000).toFixed(1) : '–';
  }
  levelSel.addEventListener('change', () => {
    settings.level = levelSel.value;
    saveSettings();
    next();
  });
  strict.addEventListener('change', () => {
    settings.octaveStrict = strict.checked;
    saveSettings();
  });
  $('skip').addEventListener('click', () => {
    run = 0;
    stats();
    next();
  });
  next();

  return {
    onNote(midi: number): void {
      if (!task || locked || $('view-reading').hidden) return;
      const fb = $('reading-feedback');
      if (matches(task.midi, midi, settings.octaveStrict)) {
        locked = true;
        correct++;
        run++;
        times.push(performance.now() - shownAt);
        $('staff').innerHTML = staffSvg(task.midi, task.clef, task.spelling, 'ok');
        fb.textContent = `Richtig: ${noteName(task.midi, 'german')}`;
        fb.className = 'feedback ok';
        stats();
        setTimeout(next, 650);
      } else {
        wrong++;
        run = 0;
        $('staff').innerHTML = staffSvg(task.midi, task.clef, task.spelling, 'wrong');
        fb.textContent = `Gehört: ${noteName(midi, 'german')}. Versuch es nochmal.`;
        fb.className = 'feedback wrong';
        stats();
      }
    },
  };
})();

// ---------- Tonleitern ----------
const scales = (() => {
  const rootSel = $<HTMLSelectElement>('scale-root');
  const kindSel = $<HTMLSelectElement>('scale-kind');
  const roots = [60, 67, 62, 69, 64, 71, 66, 65, 70, 63, 68, 61];
  rootSel.innerHTML = roots.map((r) => `<option value="${r}">${noteName(r, 'german', false)}</option>`).join('');
  kindSel.innerHTML = Object.entries(SCALE_KINDS).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('');
  rootSel.value = String(settings.scaleRoot);
  kindSel.value = settings.scaleKind;
  let notes: number[] = [];
  let pos = 0;
  let onsets: number[] = [];
  let errors = 0;
  const key = () => `${settings.scaleRoot}-${settings.scaleKind}`;
  const title = () => `${noteName(settings.scaleRoot, 'german', false)}-${settings.scaleKind === 'major' ? 'Dur' : 'Moll'}${settings.scaleKind === 'harmonic' ? ' (harmonisch)' : ''}`;

  function reset(): void {
    notes = scaleNotes(settings.scaleRoot, settings.scaleKind);
    pos = 0;
    onsets = [];
    errors = 0;
    $('scale-title').textContent = title();
    $('scale-feedback').textContent = 'Eine Oktave hoch und wieder runter, ab dem markierten Ton';
    $('scale-feedback').className = 'feedback';
    $('s-tempo').textContent = '–';
    $('s-even').textContent = '–';
    $('s-errors').textContent = '0';
    $('s-best').textContent = bestTempo[key()] ? String(bestTempo[key()]) : '–';
    render();
  }
  function render(miss?: number): void {
    $('scale-notes').innerHTML = notes
      .map((n, i) => `<span class="sn${i < pos ? ' done' : ''}${i === pos ? ' now' : ''}${i === pos && miss !== undefined ? ' miss' : ''}">${noteName(n, 'german', false)}</span>`)
      .join('');
  }
  const change = () => {
    settings.scaleRoot = Number(rootSel.value);
    settings.scaleKind = kindSel.value as ScaleKind;
    saveSettings();
    reset();
  };
  rootSel.addEventListener('change', change);
  kindSel.addEventListener('change', change);
  $('scale-reset').addEventListener('click', reset);
  reset();

  return {
    onNote(midi: number, now: number): void {
      if ($('view-scales').hidden || pos >= notes.length) return;
      // the octave is free: play the scale wherever you like
      if (matches(notes[pos], midi, false)) {
        onsets.push(now);
        pos++;
        render();
        const t = tempo(onsets);
        const e = evenness(onsets);
        if (t) $('s-tempo').textContent = String(t);
        if (e !== null) $('s-even').textContent = `${e} %`;
        if (pos === notes.length) {
          const fb = $('scale-feedback');
          fb.className = 'feedback ok';
          if (t && errors === 0 && t > (bestTempo[key()] ?? 0)) {
            bestTempo[key()] = t;
            store('piano.scaleBest.v1', bestTempo);
            $('s-best').textContent = String(t);
            fb.textContent = `Neuer Bestwert: ${t} Töne pro Minute. Tippe „Neu starten“ für die nächste Runde.`;
          } else {
            fb.textContent = errors ? `Geschafft, mit ${errors} ${errors === 1 ? 'Fehler' : 'Fehlern'}. Nochmal sauber?` : 'Fehlerfrei! Probier es etwas schneller.';
          }
          setTimeout(() => pos === notes.length && reset(), 6000);
        }
      } else if (pos > 0) {
        // before the first note, other notes are ignored rather than counted as errors
        errors++;
        $('s-errors').textContent = String(errors);
        $('scale-feedback').textContent = `Gehört: ${noteName(midi, 'german', false)}, erwartet: ${noteName(notes[pos], 'german', false)}`;
        $('scale-feedback').className = 'feedback wrong';
        render(midi);
      }
    },
  };
})();

// ---------- Metronom ----------
(() => {
  let metro: Metronome | null = null;
  const bpmEl = $('bpm');
  const slider = $<HTMLInputElement>('bpm-slider');
  const metre = $<HTMLSelectElement>('metre');
  const go = $('metro-go');
  metre.value = String(settings.metre);
  const beatsEl = $('beats');
  const drawBeats = () => {
    beatsEl.innerHTML = Array.from({ length: settings.metre }, (_, i) => `<span class="beat${i === 0 ? ' accent' : ''}"></span>`).join('');
  };
  const setBpm = (v: number) => {
    settings.bpm = Math.max(30, Math.min(220, Math.round(v)));
    bpmEl.textContent = String(settings.bpm);
    slider.value = String(settings.bpm);
    if (metro) metro.bpm = settings.bpm;
    saveSettings();
  };
  setBpm(settings.bpm);
  drawBeats();
  $('bpm-down').addEventListener('click', () => setBpm(settings.bpm - 2));
  $('bpm-up').addEventListener('click', () => setBpm(settings.bpm + 2));
  slider.addEventListener('input', () => setBpm(Number(slider.value)));
  metre.addEventListener('change', () => {
    settings.metre = Number(metre.value);
    if (metro) metro.beats = settings.metre;
    saveSettings();
    drawBeats();
  });
  let taps: number[] = [];
  $('tap').addEventListener('click', () => {
    const t = performance.now();
    taps = [...taps.filter((x) => t - x < 2500), t];
    if (taps.length >= 2) setBpm((60_000 * (taps.length - 1)) / (t - taps[0]));
  });
  go.addEventListener('click', async () => {
    const s = await audio();
    metro ??= new Metronome(s.ctx);
    metro.bpm = settings.bpm;
    metro.beats = settings.metre;
    metro.onBeat = (b) => {
      const dots = beatsEl.querySelectorAll('.beat');
      dots.forEach((d, i) => d.classList.toggle('on', i === b));
    };
    if (metro.running) {
      metro.stop();
      go.textContent = 'Start';
      beatsEl.querySelectorAll('.beat').forEach((d) => d.classList.remove('on'));
    } else {
      metro.start();
      go.textContent = 'Stopp';
    }
  });
})();

// ---------- footer ----------
const midiSound = $<HTMLInputElement>('midi-sound');
midiSound.checked = settings.midiSound;
midiSound.addEventListener('change', () => {
  settings.midiSound = midiSound.checked;
  if (!midiSound.checked) synth?.allOff();
  saveSettings();
});
const volume = $<HTMLInputElement>('volume');
volume.value = String(settings.volume);
volume.addEventListener('input', () => {
  settings.volume = Number(volume.value);
  synth?.setVolume(settings.volume);
  saveSettings();
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
}
