/**
 * Umgebungsgeräusche (synthetisiert, eigene AudioContext – erst nach der ersten Nutzergeste):
 * Vogelgezwitscher am Tag, Grillen in der Nacht, Brunnenplätschern (abstandsabhängig), Windrauschen bei Böen.
 * Lautstärke folgt den Effekt-Einstellungen (sfxEnabled/sfxVolume), deutlich leiser als Soundeffekte.
 */
import { useGameStore } from '../../stores/gameStore';

class AmbientAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private fountainGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private bound = false;
  private nextChirp = 0;
  private nextCricket = 0;
  private active = false;

  /** Einmalig Listener für die erste Geste registrieren. */
  bind() {
    if (this.bound || typeof window === 'undefined') return;
    this.bound = true;
    const unlock = () => {
      this.init();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.visibilityState === 'hidden') void this.ctx.suspend();
      else if (this.active) void this.ctx.resume();
    });
  }

  private init() {
    if (this.ctx) return;
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // Brunnen: gefiltertes Rauschen in Schleife
      this.fountainGain = this.loopNoise(900, 1.4, 0);
      // Wind: tiefes Rauschen
      this.windGain = this.loopNoise(320, 0.7, 0);
    } catch {
      this.ctx = null;
    }
  }

  private loopNoise(freq: number, q: number, gain: number): GainNode | null {
    if (!this.ctx || !this.noise || !this.master) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(this.master);
    src.start();
    return g;
  }

  private volume(): number {
    const s = useGameStore.getState().settings;
    return s.sfxEnabled ? s.sfxVolume * 0.28 : 0;
  }

  /**
   * Regelmässig (≈4×/s) aus der Welt aufgerufen.
   * @param outdoor draussen?
   * @param hour Stunde (0–24)
   * @param fountainDist Abstand zum nächsten Brunnen in Pixeln (Infinity = keiner)
   * @param windy Böe aktiv
   */
  update(time: number, opts: { outdoor: boolean; hour: number; fountainDist: number; windy: boolean; park: boolean }) {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    this.active = true;
    if (ctx.state === 'suspended' && document.visibilityState === 'visible') void ctx.resume();
    const vol = this.volume();
    const t = ctx.currentTime;
    this.master.gain.setTargetAtTime(opts.outdoor ? vol : vol * 0.25, t, 0.4);
    if (this.fountainGain) {
      const fv = opts.fountainDist < 260 ? (1 - opts.fountainDist / 260) * 0.5 : 0;
      this.fountainGain.gain.setTargetAtTime(opts.outdoor ? fv : 0, t, 0.3);
    }
    if (this.windGain) this.windGain.gain.setTargetAtTime(opts.outdoor && opts.windy ? 0.35 : 0.04, t, 0.8);
    if (!opts.outdoor || vol <= 0) return;
    const day = opts.hour >= 5.5 && opts.hour < 20.5;
    if (day && time > this.nextChirp) {
      this.nextChirp = time + (opts.park ? 1400 : 2600) + Math.random() * 4500;
      this.chirp();
    }
    if (!day && time > this.nextCricket) {
      this.nextCricket = time + 600 + Math.random() * 900;
      this.cricket();
    }
  }

  /** Kurzer Vogelruf (2–5 Töne mit schnellen Frequenzgleitungen). */
  private chirp() {
    const ctx = this.ctx!;
    const n = 2 + Math.floor(Math.random() * 4);
    const base = 2400 + Math.random() * 1800;
    let t = ctx.currentTime + 0.02;
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      const f0 = base * (0.9 + Math.random() * 0.3);
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f0 * (Math.random() < 0.5 ? 1.35 : 0.75), t + 0.07);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.09, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      o.connect(g).connect(this.master!);
      o.start(t);
      o.stop(t + 0.1);
      t += 0.09 + Math.random() * 0.05;
    }
  }

  /** Zirpen: schnelle Pulsfolge um 4.5 kHz. */
  private cricket() {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = 4300 + Math.random() * 600;
    const t = ctx.currentTime + 0.01;
    g.gain.setValueAtTime(0, t);
    for (let i = 0; i < 6; i++) {
      g.gain.setValueAtTime(0.025, t + i * 0.035);
      g.gain.setValueAtTime(0, t + i * 0.035 + 0.018);
    }
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + 0.25);
  }

  /** Beim Verlassen der Welt stummschalten. */
  mute() {
    this.active = false;
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
  }
}

export const ambientAudio = new AmbientAudio();
