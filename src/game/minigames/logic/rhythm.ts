/**
 * Rhythmus-Minigame (Bizepscurls): Noten laufen auf eine Trefferlinie zu und müssen im Takt getroffen werden.
 */
import type { Judgement } from './timing';

export interface RhythmNote {
  time: number;
  judged: Judgement | null;
}

export const PERFECT_WINDOW = 0.075;
export const GOOD_WINDOW = 0.16;

export class RhythmLogic {
  readonly notes: RhythmNote[] = [];
  readonly beat: number;
  readonly leadIn = 1.6;
  time = 0;
  hits = 0;
  perfect = 0;
  misses = 0;

  constructor(reps: number, intensity: number, seed = 7) {
    const i = Math.max(0, Math.min(1, intensity));
    const bpm = 72 + i * 48;
    this.beat = 60 / bpm;
    let s = seed >>> 0;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    let t = this.leadIn;
    for (let n = 0; n < reps; n++) {
      this.notes.push({ time: t, judged: null });
      // Bei höherer Intensität gelegentlich halbe Schläge (synkopisch) oder Pausen.
      const r = rand();
      if (i > 0.4 && r < i * 0.3) t += this.beat / 2;
      else if (r > 0.85) t += this.beat * 2;
      else t += this.beat;
    }
  }

  get endTime() {
    return (this.notes.at(-1)?.time ?? 0) + GOOD_WINDOW + 0.4;
  }

  get finished() {
    return this.time >= this.endTime || this.notes.every((n) => n.judged);
  }

  /** Zeit fortschreiben; überfällige Noten werden als verpasst gewertet. */
  update(dt: number): RhythmNote[] {
    this.time += dt;
    const missed: RhythmNote[] = [];
    for (const n of this.notes)
      if (!n.judged && this.time - n.time > GOOD_WINDOW) {
        n.judged = 'miss';
        this.misses++;
        missed.push(n);
      }
    return missed;
  }

  press(): { judgement: Judgement; note: RhythmNote | null } {
    let best: RhythmNote | null = null;
    let bestD = Infinity;
    for (const n of this.notes) {
      if (n.judged) continue;
      const d = Math.abs(n.time - this.time);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    if (!best || bestD > GOOD_WINDOW) return { judgement: 'miss', note: null };
    const j: Judgement = bestD <= PERFECT_WINDOW ? 'perfect' : 'good';
    best.judged = j;
    this.hits++;
    if (j === 'perfect') this.perfect++;
    return { judgement: j, note: best };
  }
}
