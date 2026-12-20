import { hueFor, isBlack, noteName, pianoRange, type NoteNaming } from './notes';

export interface KeyboardCallbacks {
  onPress(midi: number, velocity: number): void;
  onRelease(midi: number): void;
}

/**
 * 88-key on-screen keyboard. Supports multi-touch, mouse, pen and
 * glissando (sliding a finger across keys). Velocity comes from the
 * vertical touch position: pressing near the front of a key plays louder.
 */
export class Keyboard {
  readonly el: HTMLElement;
  private keys = new Map<number, HTMLElement>();
  private pointerNote = new Map<number, number>();
  private lit = new Map<number, number>(); // midi -> number of sources holding it

  constructor(private cb: KeyboardCallbacks) {
    this.el = document.createElement('div');
    this.el.className = 'keys';
    this.el.setAttribute('role', 'group');
    this.el.setAttribute('aria-label', 'Klaviatur');
    let whiteIndex = 0;
    for (const midi of pianoRange()) {
      const k = document.createElement('div');
      const black = isBlack(midi);
      k.className = black ? 'key black' : 'key white';
      k.dataset.midi = String(midi);
      k.style.setProperty('--hue', String(hueFor(midi)));
      if (black) {
        k.style.setProperty('--i', String(whiteIndex));
      } else {
        k.style.setProperty('--i', String(whiteIndex));
        whiteIndex++;
      }
      const label = document.createElement('span');
      label.className = 'label';
      k.appendChild(label);
      const hint = document.createElement('span');
      hint.className = 'hint';
      k.appendChild(hint);
      this.keys.set(midi, k);
      this.el.appendChild(k);
    }
    this.el.style.setProperty('--whites', String(whiteIndex));
    this.bindPointer();
  }

  setNaming(naming: NoteNaming, show: 'c' | 'all' | 'none'): void {
    for (const [midi, k] of this.keys) {
      const label = k.querySelector('.label') as HTMLElement;
      const visible = show === 'all' ? !isBlack(midi) : show === 'c' ? midi % 12 === 0 : false;
      label.textContent = visible ? noteName(midi, naming) : '';
    }
  }

  setHints(hints: Map<number, string>): void {
    for (const [midi, k] of this.keys) {
      const hint = k.querySelector('.hint') as HTMLElement;
      hint.textContent = hints.get(midi) ?? '';
      k.classList.toggle('in-reach', hints.has(midi));
    }
  }

  light(midi: number, on: boolean): void {
    const k = this.keys.get(midi);
    if (!k) return;
    const n = (this.lit.get(midi) ?? 0) + (on ? 1 : -1);
    if (n <= 0) {
      this.lit.delete(midi);
      k.classList.remove('down');
    } else {
      this.lit.set(midi, n);
      k.classList.add('down');
    }
  }

  clearLights(): void {
    for (const midi of [...this.lit.keys()]) {
      this.lit.delete(midi);
      this.keys.get(midi)?.classList.remove('down');
    }
  }

  keyRect(midi: number): DOMRect | undefined {
    return this.keys.get(midi)?.getBoundingClientRect();
  }

  scrollToNote(midi: number, smooth = true): void {
    const k = this.keys.get(midi);
    const scroller = this.el.parentElement;
    if (!k || !scroller) return;
    const target = k.offsetLeft - scroller.clientWidth / 2 + k.offsetWidth * 6;
    scroller.scrollTo({ left: target, behavior: smooth ? 'smooth' : 'auto' });
  }

  private noteAt(x: number, y: number): { midi: number; velocity: number } | null {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('.key');
    if (!el || !this.el.contains(el)) return null;
    const r = el.getBoundingClientRect();
    const depth = Math.max(0, Math.min(1, (y - r.top) / r.height));
    return { midi: Number(el.dataset.midi), velocity: 0.35 + depth * 0.6 };
  }

  private bindPointer(): void {
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      this.el.setPointerCapture(e.pointerId);
      const hit = this.noteAt(e.clientX, e.clientY);
      if (!hit) return;
      const pressure = e.pointerType === 'pen' && e.pressure > 0 ? 0.3 + e.pressure * 0.7 : hit.velocity;
      this.pointerNote.set(e.pointerId, hit.midi);
      this.cb.onPress(hit.midi, pressure);
    };
    const move = (e: PointerEvent) => {
      if (!this.pointerNote.has(e.pointerId)) return;
      const hit = this.noteAt(e.clientX, e.clientY);
      const prev = this.pointerNote.get(e.pointerId)!;
      if (hit && hit.midi !== prev) {
        this.cb.onRelease(prev);
        this.pointerNote.set(e.pointerId, hit.midi);
        this.cb.onPress(hit.midi, hit.velocity * 0.85);
      }
    };
    const up = (e: PointerEvent) => {
      const prev = this.pointerNote.get(e.pointerId);
      if (prev === undefined) return;
      this.pointerNote.delete(e.pointerId);
      this.cb.onRelease(prev);
    };
    this.el.addEventListener('pointerdown', down);
    this.el.addEventListener('pointermove', move);
    this.el.addEventListener('pointerup', up);
    this.el.addEventListener('pointercancel', up);
    this.el.addEventListener('lostpointercapture', up);
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}
