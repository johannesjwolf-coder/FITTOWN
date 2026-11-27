/**
 * Rundenzählung auf der Laufbahn: Checkpoints müssen in Reihenfolge (in beide Richtungen) durchlaufen werden.
 * Reine Logik ohne Phaser – getestet in tests/unit/lapTracker.test.ts.
 */
export type LapEvent = 'start' | 'checkpoint' | 'lap' | null;

export class LapTracker {
  readonly count: number;
  private started = false;
  private dir = 0;
  private last = 0;
  private visited = 0;

  constructor(count: number) {
    this.count = count;
  }

  get isStarted() {
    return this.started;
  }

  /** Nächster erwarteter Checkpoint (für Hinweise im HUD). */
  get expected(): number {
    if (!this.started) return 0;
    if (this.dir === 0) return 1;
    return (this.last + this.dir + this.count) % this.count;
  }

  hit(i: number): LapEvent {
    if (!this.started) {
      if (i !== 0) return null;
      this.started = true;
      this.dir = 0;
      this.last = 0;
      this.visited = 0;
      return 'start';
    }
    if (i === this.last) return null;
    if (this.dir === 0) {
      if (i === 1) this.dir = 1;
      else if (i === this.count - 1) this.dir = -1;
      else return null;
      this.last = i;
      this.visited = 1;
      return 'checkpoint';
    }
    const expected = (this.last + this.dir + this.count) % this.count;
    if (i === expected) {
      this.last = i;
      this.visited++;
      if (i === 0 && this.visited >= this.count) {
        this.visited = 0;
        this.dir = 0;
        return 'lap';
      }
      return 'checkpoint';
    }
    if (i === 0) {
      // Abgekürzt oder umgedreht: Runde beginnt neu.
      this.dir = 0;
      this.last = 0;
      this.visited = 0;
      return 'start';
    }
    return null;
  }
}
