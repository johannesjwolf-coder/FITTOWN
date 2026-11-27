/**
 * Ausdauer-Minigame (Laufband): Tempo durch Halten steigern, im Zielbereich bleiben, Puste einteilen.
 */
export class EnduranceLogic {
  readonly duration: number;
  readonly targetSpeed: number;
  readonly maxReps: number;
  time = 0;
  /** aktuelles Tempo in km/h */
  pace = 0;
  stamina = 100;
  holding = false;
  exhaustedUntil = 0;
  zoneTime = 0;
  distance = 0;
  segments = 0;
  private segmentAcc = 0;
  private readonly intensity: number;
  private readonly staminaBonus: number;

  constructor(opts: { targetSpeed: number; intensity: number; staminaBonus?: number; reps: number; duration?: number }) {
    this.targetSpeed = opts.targetSpeed;
    this.intensity = Math.max(0, Math.min(1, opts.intensity));
    this.staminaBonus = opts.staminaBonus ?? 0;
    this.maxReps = opts.reps;
    this.duration = opts.duration ?? 30;
  }

  /** Zielbereich bewegt sich langsam (Steigungen/Tempowechsel). */
  get zoneCenter() {
    return this.targetSpeed + Math.sin(this.time * 0.45) * (0.8 + this.intensity * 1.4) + Math.sin(this.time * 1.3) * 0.3 * this.intensity;
  }

  get zoneHalf() {
    return 1.7 - this.intensity * 0.6;
  }

  get inZone() {
    return Math.abs(this.pace - this.zoneCenter) <= this.zoneHalf;
  }

  get finished() {
    return this.time >= this.duration;
  }

  get zoneRatio() {
    return this.time > 0 ? Math.min(1, this.zoneTime / this.time) : 0;
  }

  update(dt: number) {
    if (this.finished) return;
    this.time += dt;
    const exhausted = this.time < this.exhaustedUntil;
    const accel = 7 + this.targetSpeed * 0.15;
    if (this.holding && !exhausted) this.pace += accel * dt;
    else this.pace -= (exhausted ? 9 : 5) * dt;
    this.pace = Math.max(0, Math.min(24, this.pace));
    const over = this.pace > this.zoneCenter + this.zoneHalf;
    const drainMult = 1 - Math.min(0.5, this.staminaBonus);
    if (over) this.stamina -= (16 + this.intensity * 10) * drainMult * dt;
    else if (this.inZone) this.stamina -= (2 + this.intensity * 4) * drainMult * dt;
    else this.stamina += 9 * dt;
    if (this.holding) this.stamina -= 1.5 * drainMult * dt;
    this.stamina = Math.max(0, Math.min(100, this.stamina));
    if (this.stamina <= 0 && !exhausted) this.exhaustedUntil = this.time + 2;
    // 30 s Spiel = 10 Minuten Laufen → Zeitfaktor 20
    this.distance += (this.pace / 3.6) * dt * 20;
    if (this.inZone) {
      this.zoneTime += dt;
      this.segmentAcc += dt;
      const segLen = this.duration / this.maxReps;
      while (this.segmentAcc >= segLen && this.segments < this.maxReps) {
        this.segmentAcc -= segLen;
        this.segments++;
      }
    }
  }
}
