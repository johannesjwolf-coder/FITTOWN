/**
 * Timing-Minigame (Bankdrücken, Latzug): Ein Marker pendelt über eine Leiste; Treffer im Zielbereich zählen.
 */
export type Judgement = 'perfect' | 'good' | 'miss';

export interface TimingConfig {
  reps: number;
  /** 0 (leicht) … 1 (schwer) */
  intensity: number;
}

export class TimingLogic {
  readonly reps: number;
  /** Markerposition 0…1 */
  pos = 0;
  private dir = 1;
  speed: number;
  zoneCenter: number;
  zoneHalf: number;
  perfectHalf: number;
  done = 0;
  hits = 0;
  perfect = 0;
  misses = 0;
  private readonly intensity: number;
  private seed: number;

  constructor(cfg: TimingConfig, seed = 1) {
    this.reps = cfg.reps;
    this.intensity = Math.max(0, Math.min(1, cfg.intensity));
    this.seed = seed;
    this.speed = 0.55 + this.intensity * 0.75;
    this.zoneHalf = 0.16 - this.intensity * 0.07;
    this.perfectHalf = Math.max(0.025, this.zoneHalf * 0.32);
    this.zoneCenter = this.nextZoneCenter();
  }

  private rand() {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  private nextZoneCenter() {
    const margin = this.zoneHalf + 0.08;
    return margin + this.rand() * (1 - margin * 2);
  }

  get finished() {
    return this.done >= this.reps;
  }

  update(dtSeconds: number) {
    if (this.finished) return;
    this.pos += this.dir * this.speed * dtSeconds;
    if (this.pos >= 1) {
      this.pos = 2 - this.pos;
      this.dir = -1;
    } else if (this.pos <= 0) {
      this.pos = -this.pos;
      this.dir = 1;
    }
  }

  judge(pos = this.pos): Judgement {
    const d = Math.abs(pos - this.zoneCenter);
    if (d <= this.perfectHalf) return 'perfect';
    if (d <= this.zoneHalf) return 'good';
    return 'miss';
  }

  /** Spieler drückt: wertet aus, Ermüdung erhöht das Tempo, neuer Zielbereich. */
  press(): Judgement {
    const j = this.judge();
    this.done++;
    if (j === 'miss') this.misses++;
    else {
      this.hits++;
      if (j === 'perfect') this.perfect++;
    }
    this.speed *= 1.04 + this.intensity * 0.03;
    this.zoneCenter = this.nextZoneCenter();
    return j;
  }
}
