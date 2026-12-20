export interface MidiHandlers {
  onNoteOn(midi: number, velocity: number): void;
  onNoteOff(midi: number): void;
  onSustain(on: boolean): void;
  onDevices(names: string[]): void;
}

/** Connects every MIDI input (keyboards, e-pianos) via Web MIDI, hot-plug aware. */
export async function connectMidi(h: MidiHandlers): Promise<boolean> {
  if (!('requestMIDIAccess' in navigator)) return false;
  try {
    const access = await navigator.requestMIDIAccess();
    const bind = () => {
      const names: string[] = [];
      access.inputs.forEach((input) => {
        names.push(input.name ?? 'MIDI');
        input.onmidimessage = (e) => {
          const d = e.data;
          if (!d || d.length < 2) return;
          const cmd = d[0] & 0xf0;
          const a = d[1];
          const b = d.length > 2 ? d[2] : 0;
          if (cmd === 0x90 && b > 0) h.onNoteOn(a, b / 127);
          else if (cmd === 0x80 || (cmd === 0x90 && b === 0)) h.onNoteOff(a);
          else if (cmd === 0xb0 && a === 64) h.onSustain(b >= 64);
        };
      });
      h.onDevices(names);
    };
    access.onstatechange = bind;
    bind();
    return true;
  } catch {
    return false;
  }
}
