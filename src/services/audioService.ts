/**
 * Audio: Alle Klänge werden zur Laufzeit mit der Web Audio API synthetisiert (keine Fremddateien, keine Lizenzfragen).
 * – Soundeffekte: kleine Oszillator-/Rausch-Rezepte
 * – Musik: generative, ruhige Loops je nach Stimmung (Ort)
 * Musik und Effekte haben getrennte Lautstärken und lassen sich einzeln abschalten.
 */
import type { Settings } from '../types/game';

export type SfxName =
  | 'click'
  | 'open'
  | 'close'
  | 'coin'
  | 'error'
  | 'levelup'
  | 'quest'
  | 'reward'
  | 'record'
  | 'eat'
  | 'drink'
  | 'cook'
  | 'pickup'
  | 'cloth'
  | 'equip'
  | 'door'
  | 'step'
  | 'sleep'
  | 'relax'
  | 'lap'
  | 'bell'
  | 'success'
  | 'fail'
  | 'perfect'
  | 'good'
  | 'miss'
  | 'beat'
  | 'lift'
  | 'whoosh'
  | 'talk';

export type Mood = 'menu' | 'town' | 'home' | 'gym' | 'market' | 'park' | 'night';

interface Note {
  f: number;
  d: number;
  t?: number;
  type?: OscillatorType;
  g?: number;
  slide?: number;
}

const N = (name: string): number => {
  const m = /^([A-G])(#|b)?(\d)$/.exec(name);
  if (!m) return 440;
  const idx = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 }[m[1] as 'C'] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return 440 * Math.pow(2, (idx + (Number(m[3]) - 4) * 12) / 12);
};

const SFX: Record<SfxName, Note[] | 'noise-step' | 'noise-door' | 'noise-whoosh'> = {
  click: [{ f: 880, d: 0.04, type: 'square', g: 0.08 }],
  open: [
    { f: N('E5'), d: 0.06, type: 'triangle', g: 0.15 },
    { f: N('A5'), d: 0.08, t: 0.05, type: 'triangle', g: 0.15 },
  ],
  close: [
    { f: N('A5'), d: 0.06, type: 'triangle', g: 0.12 },
    { f: N('E5'), d: 0.08, t: 0.05, type: 'triangle', g: 0.12 },
  ],
  coin: [
    { f: N('B5'), d: 0.07, type: 'square', g: 0.1 },
    { f: N('E6'), d: 0.18, t: 0.07, type: 'square', g: 0.1 },
  ],
  error: [
    { f: 220, d: 0.12, type: 'sawtooth', g: 0.08 },
    { f: 180, d: 0.16, t: 0.1, type: 'sawtooth', g: 0.08 },
  ],
  levelup: [
    { f: N('C5'), d: 0.12, type: 'square', g: 0.12 },
    { f: N('E5'), d: 0.12, t: 0.1, type: 'square', g: 0.12 },
    { f: N('G5'), d: 0.12, t: 0.2, type: 'square', g: 0.12 },
    { f: N('C6'), d: 0.4, t: 0.3, type: 'square', g: 0.12 },
    { f: N('G4'), d: 0.5, t: 0.3, type: 'triangle', g: 0.15 },
  ],
  quest: [
    { f: N('G5'), d: 0.1, type: 'triangle', g: 0.15 },
    { f: N('D6'), d: 0.25, t: 0.09, type: 'triangle', g: 0.15 },
  ],
  reward: [
    { f: N('C6'), d: 0.08, type: 'square', g: 0.08 },
    { f: N('E6'), d: 0.08, t: 0.07, type: 'square', g: 0.08 },
    { f: N('G6'), d: 0.25, t: 0.14, type: 'square', g: 0.08 },
  ],
  record: [
    { f: N('A5'), d: 0.1, type: 'square', g: 0.1 },
    { f: N('C#6'), d: 0.1, t: 0.1, type: 'square', g: 0.1 },
    { f: N('E6'), d: 0.35, t: 0.2, type: 'square', g: 0.1 },
  ],
  eat: [
    { f: 300, d: 0.05, type: 'square', g: 0.06 },
    { f: 260, d: 0.05, t: 0.12, type: 'square', g: 0.06 },
    { f: 320, d: 0.05, t: 0.24, type: 'square', g: 0.06 },
  ],
  drink: [{ f: 500, d: 0.25, type: 'sine', g: 0.12, slide: 900 }],
  cook: [
    { f: N('E5'), d: 0.1, type: 'triangle', g: 0.12 },
    { f: N('G5'), d: 0.1, t: 0.1, type: 'triangle', g: 0.12 },
    { f: N('B5'), d: 0.25, t: 0.2, type: 'triangle', g: 0.12 },
  ],
  pickup: [{ f: N('A5'), d: 0.12, type: 'triangle', g: 0.12, slide: N('E6') }],
  cloth: 'noise-whoosh',
  equip: [
    { f: 400, d: 0.05, type: 'square', g: 0.08 },
    { f: 800, d: 0.08, t: 0.05, type: 'square', g: 0.08 },
  ],
  door: 'noise-door',
  step: 'noise-step',
  sleep: [
    { f: N('E5'), d: 0.4, type: 'sine', g: 0.12 },
    { f: N('C5'), d: 0.4, t: 0.35, type: 'sine', g: 0.12 },
    { f: N('G4'), d: 0.7, t: 0.7, type: 'sine', g: 0.12 },
  ],
  relax: [
    { f: N('G4'), d: 0.5, type: 'sine', g: 0.1 },
    { f: N('D5'), d: 0.6, t: 0.2, type: 'sine', g: 0.08 },
  ],
  lap: [
    { f: N('D6'), d: 0.08, type: 'square', g: 0.08 },
    { f: N('D6'), d: 0.08, t: 0.12, type: 'square', g: 0.08 },
    { f: N('A6'), d: 0.2, t: 0.24, type: 'square', g: 0.08 },
  ],
  bell: [
    { f: N('A5'), d: 0.6, type: 'sine', g: 0.14 },
    { f: N('E5'), d: 0.8, t: 0.3, type: 'sine', g: 0.12 },
  ],
  success: [
    { f: N('C5'), d: 0.08, type: 'triangle', g: 0.14 },
    { f: N('G5'), d: 0.2, t: 0.08, type: 'triangle', g: 0.14 },
  ],
  fail: [
    { f: N('E4'), d: 0.12, type: 'triangle', g: 0.14 },
    { f: N('C4'), d: 0.25, t: 0.1, type: 'triangle', g: 0.14 },
  ],
  perfect: [
    { f: N('E6'), d: 0.06, type: 'square', g: 0.09 },
    { f: N('B6'), d: 0.12, t: 0.05, type: 'square', g: 0.09 },
  ],
  good: [{ f: N('C6'), d: 0.08, type: 'square', g: 0.08 }],
  miss: [{ f: 150, d: 0.15, type: 'sawtooth', g: 0.07, slide: 90 }],
  beat: [{ f: N('C5'), d: 0.03, type: 'square', g: 0.05 }],
  lift: [{ f: 140, d: 0.12, type: 'triangle', g: 0.15, slide: 90 }],
  whoosh: 'noise-whoosh',
  talk: [
    { f: N('A4'), d: 0.04, type: 'square', g: 0.05 },
    { f: N('C5'), d: 0.04, t: 0.06, type: 'square', g: 0.05 },
  ],
};

/** Akkordfolgen (Grundtöne + Akkordtöne als Notennamen) je Stimmung. */
const MOODS: Record<Mood, { bpm: number; chords: string[][]; lead: OscillatorType; pad: OscillatorType; melody: boolean }> = {
  menu: { bpm: 76, chords: [['C3', 'E4', 'G4', 'B4'], ['A2', 'C4', 'E4', 'G4'], ['F2', 'A3', 'C4', 'E4'], ['G2', 'B3', 'D4', 'F4']], lead: 'triangle', pad: 'sine', melody: true },
  town: { bpm: 84, chords: [['F2', 'A3', 'C4', 'E4'], ['G2', 'B3', 'D4', 'G4'], ['E2', 'G3', 'B3', 'D4'], ['A2', 'C4', 'E4', 'G4']], lead: 'triangle', pad: 'sine', melody: true },
  home: { bpm: 70, chords: [['D3', 'F#4', 'A4', 'C#5'], ['B2', 'D4', 'F#4', 'A4'], ['G2', 'B3', 'D4', 'F#4'], ['A2', 'C#4', 'E4', 'G4']], lead: 'sine', pad: 'sine', melody: true },
  gym: { bpm: 104, chords: [['A2', 'C4', 'E4', 'G4'], ['F2', 'A3', 'C4', 'E4'], ['C3', 'E4', 'G4', 'B4'], ['G2', 'B3', 'D4', 'F4']], lead: 'square', pad: 'triangle', melody: true },
  market: { bpm: 92, chords: [['C3', 'E4', 'G4', 'A4'], ['F2', 'A3', 'C4', 'D4'], ['G2', 'B3', 'D4', 'E4'], ['C3', 'E4', 'G4', 'C5']], lead: 'triangle', pad: 'sine', melody: true },
  park: { bpm: 80, chords: [['G2', 'B3', 'D4', 'F#4'], ['E2', 'G3', 'B3', 'D4'], ['C3', 'E4', 'G4', 'B4'], ['D3', 'F#4', 'A4', 'C5']], lead: 'sine', pad: 'triangle', melody: true },
  night: { bpm: 62, chords: [['A2', 'C4', 'E4', 'G4'], ['F2', 'A3', 'C4', 'E4'], ['D3', 'F4', 'A4', 'C5'], ['E2', 'G#3', 'B3', 'D4']], lead: 'sine', pad: 'sine', melody: false },
};

class AudioService {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private settings: Pick<Settings, 'musicEnabled' | 'sfxEnabled' | 'musicVolume' | 'sfxVolume'> = {
    musicEnabled: true,
    sfxEnabled: true,
    musicVolume: 0.5,
    sfxVolume: 0.7,
  };
  private mood: Mood | null = null;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private nextBeatTime = 0;
  private beat = 0;
  private lastPlayed = new Map<SfxName, number>();
  private unlockBound = false;

  /** Muss nach einer Nutzergeste aufgerufen werden (Autoplay-Regeln der Browser). */
  unlock(): void {
    if (typeof window === 'undefined') return;
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.9;
        this.master.connect(this.ctx.destination);
        this.sfxBus = this.ctx.createGain();
        this.musicBus = this.ctx.createGain();
        this.sfxBus.connect(this.master);
        this.musicBus.connect(this.master);
        this.applyVolumes();
        const len = this.ctx.sampleRate * 0.5;
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      if (this.mood && !this.musicTimer) this.startMusicLoop();
    } catch {
      this.ctx = null;
    }
  }

  /** Registriert einmalig globale Listener, die Audio bei der ersten Interaktion freischalten. */
  bindUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const handler = () => this.unlock();
    window.addEventListener('pointerdown', handler, { passive: true });
    window.addEventListener('keydown', handler);
  }

  applySettings(s: Pick<Settings, 'musicEnabled' | 'sfxEnabled' | 'musicVolume' | 'sfxVolume'>): void {
    this.settings = { musicEnabled: s.musicEnabled, sfxEnabled: s.sfxEnabled, musicVolume: s.musicVolume, sfxVolume: s.sfxVolume };
    this.applyVolumes();
  }

  private applyVolumes() {
    if (!this.ctx || !this.sfxBus || !this.musicBus) return;
    const t = this.ctx.currentTime;
    this.sfxBus.gain.setTargetAtTime(this.settings.sfxEnabled ? this.settings.sfxVolume : 0, t, 0.05);
    this.musicBus.gain.setTargetAtTime(this.settings.musicEnabled ? this.settings.musicVolume * 0.35 : 0, t, 0.2);
  }

  play(name: SfxName): void {
    if (!this.ctx || !this.sfxBus || !this.settings.sfxEnabled || this.settings.sfxVolume <= 0) return;
    const now = performance.now();
    const minGap = name === 'step' ? 60 : 30;
    if (now - (this.lastPlayed.get(name) ?? 0) < minGap) return;
    this.lastPlayed.set(name, now);
    const recipe = SFX[name];
    const t0 = this.ctx.currentTime + 0.005;
    if (typeof recipe === 'string') this.playNoise(recipe, t0);
    else for (const n of recipe) this.tone(n, t0, this.sfxBus);
  }

  private tone(n: Note, t0: number, bus: GainNode, attack = 0.005) {
    if (!this.ctx) return;
    const start = t0 + (n.t ?? 0);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = n.type ?? 'square';
    osc.frequency.setValueAtTime(n.f, start);
    if (n.slide) osc.frequency.exponentialRampToValueAtTime(n.slide, start + n.d);
    const peak = n.g ?? 0.1;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(peak, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + n.d);
    osc.connect(g).connect(bus);
    osc.start(start);
    osc.stop(start + n.d + 0.05);
  }

  private playNoise(kind: 'noise-step' | 'noise-door' | 'noise-whoosh', t0: number) {
    if (!this.ctx || !this.noiseBuffer || !this.sfxBus) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    let dur = 0.05;
    if (kind === 'noise-step') {
      filter.type = 'lowpass';
      filter.frequency.value = 700 + Math.random() * 300;
      dur = 0.05;
      g.gain.setValueAtTime(0.12, t0);
    } else if (kind === 'noise-door') {
      filter.type = 'bandpass';
      filter.frequency.value = 400;
      dur = 0.25;
      g.gain.setValueAtTime(0.25, t0);
      this.tone({ f: 120, d: 0.15, t: 0.12, type: 'triangle', g: 0.2 }, t0, this.sfxBus);
    } else {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(600, t0);
      filter.frequency.exponentialRampToValueAtTime(2400, t0 + 0.2);
      dur = 0.22;
      g.gain.setValueAtTime(0.12, t0);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(this.sfxBus);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  // ───────────── Musik ─────────────

  setMood(mood: Mood | null): void {
    if (mood === this.mood) return;
    this.mood = mood;
    this.beat = 0;
    if (!mood) {
      this.stopMusicLoop();
      return;
    }
    if (this.ctx && !this.musicTimer) this.startMusicLoop();
  }

  private startMusicLoop() {
    if (!this.ctx) return;
    this.nextBeatTime = this.ctx.currentTime + 0.1;
    this.musicTimer = setInterval(() => this.scheduleMusic(), 120);
  }

  private stopMusicLoop() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  private scheduleMusic() {
    if (!this.ctx || !this.musicBus || !this.mood) return;
    if (this.ctx.state !== 'running') return;
    const m = MOODS[this.mood];
    const beatLen = 60 / m.bpm / 2; // Achtel
    while (this.nextBeatTime < this.ctx.currentTime + 0.4) {
      const t = this.nextBeatTime;
      const bar = Math.floor(this.beat / 8) % m.chords.length;
      const step = this.beat % 8;
      const chord = m.chords[bar];
      if (step === 0) {
        // Pad: Akkord über einen Takt
        for (const name of chord.slice(1)) this.tone({ f: N(name), d: beatLen * 8, type: m.pad, g: 0.05 }, t, this.musicBus, 0.25);
        this.tone({ f: N(chord[0]), d: beatLen * 7, type: 'triangle', g: 0.09 }, t, this.musicBus, 0.02);
      }
      if (step === 4) this.tone({ f: N(chord[0]) * 1.5, d: beatLen * 3, type: 'triangle', g: 0.05 }, t, this.musicBus, 0.02);
      // Arpeggio / Melodie (deterministisch-pseudozufällig)
      if (m.melody) {
        const pattern = [1, 2, 3, 2, 1, 3, 2, 3];
        const hash = (this.beat * 2654435761) >>> 0;
        const play = step % 2 === 0 || hash % 3 === 0;
        if (play) {
          const idx = pattern[(step + bar) % pattern.length];
          const octave = hash % 5 === 0 ? 2 : 1;
          this.tone({ f: N(chord[idx]) * octave, d: beatLen * 1.6, type: m.lead, g: m.lead === 'square' ? 0.025 : 0.05 }, t, this.musicBus, 0.01);
        }
      } else if (step % 4 === 0) {
        this.tone({ f: N(chord[1 + (bar % 3)]) * 2, d: beatLen * 3, type: 'sine', g: 0.04 }, t, this.musicBus, 0.05);
      }
      this.nextBeatTime += beatLen;
      this.beat++;
    }
  }
}

export const audio = new AudioService();
