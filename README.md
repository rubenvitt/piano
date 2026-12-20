# Piano

A modern piano in the browser. No samples, no backend: the sound is synthesized with the Web Audio API, so it starts instantly and works offline (installable as a PWA).

## Features

- 88 keys, multi-touch, glissando, pen pressure, velocity from where you hit the key
- Computer keyboard: `A`–`K` white keys, `W E T Z/Y U O P` black keys, `Shift` = louder, `Space` = sustain pedal, `←`/`→` (or `Q`/`X`) = octave
- MIDI keyboards are detected automatically (Web MIDI, incl. sustain pedal CC64)
- Live chord and interval detection (German or international note names)
- Glowing note ribbons rising from the keys
- Record and play back what you played
- Volume, reverb, key labels; settings are remembered

## Development

```bash
npm install
npm run dev     # http://localhost:5173
npm test
npm run build   # static site in dist/
```
