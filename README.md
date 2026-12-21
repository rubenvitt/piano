# Piano

A practice companion for a real piano, in the browser. It listens to your acoustic piano through the microphone (or to a MIDI keyboard), logs your practice time automatically and gives live feedback in small exercises. No backend: everything stays in your browser.

## Features

- **Automatic practice log**: a few notes in a row start a session, 90 s of silence ends it. Daily goal ring, streak, last 7 days.
- **Note reading**: a note appears on the staff, you play it on your piano. Levels from treble clef basics to ledger lines and accidentals.
- **Scales**: major and minor scales up and down, checked note by note, with tempo, evenness and personal best.
- **Metronome**: sample-accurate, tap tempo, 2/4 to 6/8.
- **MIDI**: keyboards are detected automatically and can play through the built-in piano sound.

Pitch detection uses YIN on the microphone signal and works for single notes (exercises) and for counting played notes.

## Development

```bash
npm install
npm run dev     # http://localhost:5173 (microphone needs localhost or https)
npm test
npm run build   # static site in dist/
```

Every push to the default branch is deployed to GitHub Pages (https://rubenvitt.github.io/piano/) once Pages is set to "GitHub Actions" in the repository settings.
