import { describe, expect, it } from 'vitest';
import { TimingLogic } from '../../src/game/minigames/logic/timing';
import { RhythmLogic, PERFECT_WINDOW } from '../../src/game/minigames/logic/rhythm';
import { EnduranceLogic } from '../../src/game/minigames/logic/endurance';
import { SortingLogic } from '../../src/game/minigames/logic/sorting';
import { LapTracker } from '../../src/game/systems/LapTracker';

describe('Timing-Minigame', () => {
  it('Treffer im Zentrum ist perfekt, ausserhalb ein Fehlversuch', () => {
    const t = new TimingLogic({ reps: 8, intensity: 0.3 }, 42);
    expect(t.judge(t.zoneCenter)).toBe('perfect');
    expect(t.judge(t.zoneCenter + t.zoneHalf * 0.9)).toBe('good');
    expect(t.judge(t.zoneCenter > 0.5 ? 0 : 1)).toBe('miss');
  });

  it('höhere Intensität macht die Zone schmaler und den Marker schneller', () => {
    const easy = new TimingLogic({ reps: 8, intensity: 0 });
    const hard = new TimingLogic({ reps: 8, intensity: 1 });
    expect(hard.zoneHalf).toBeLessThan(easy.zoneHalf);
    expect(hard.speed).toBeGreaterThan(easy.speed);
  });

  it('zählt Wiederholungen bis zum Satzende', () => {
    const t = new TimingLogic({ reps: 3, intensity: 0.2 }, 1);
    for (let i = 0; i < 3; i++) {
      t.pos = t.zoneCenter;
      t.press();
    }
    expect(t.finished).toBe(true);
    expect(t.hits).toBe(3);
    expect(t.perfect).toBe(3);
  });

  it('Marker bleibt im Bereich 0…1', () => {
    const t = new TimingLogic({ reps: 8, intensity: 1 });
    for (let i = 0; i < 500; i++) {
      t.update(0.016);
      expect(t.pos).toBeGreaterThanOrEqual(0);
      expect(t.pos).toBeLessThanOrEqual(1);
    }
  });
});

describe('Rhythmus-Minigame', () => {
  it('Treffer auf dem Schlag ist perfekt, verpasste Noten zählen als Fehler', () => {
    const r = new RhythmLogic(4, 0.2, 9);
    r.update(r.notes[0].time);
    expect(r.press().judgement).toBe('perfect');
    r.update(r.notes[1].time - r.time + PERFECT_WINDOW * 0.5);
    expect(r.press().judgement).toBe('perfect');
    r.update(r.notes[3].time - r.time + 1);
    expect(r.misses).toBe(2);
    expect(r.finished).toBe(true);
  });

  it('Drücken ohne Note in der Nähe ist ein Fehlversuch', () => {
    const r = new RhythmLogic(4, 0, 1);
    expect(r.press().judgement).toBe('miss');
  });
});

describe('Ausdauer-Minigame', () => {
  it('Tempo im Zielbereich sammelt Segmente und Distanz', () => {
    const e = new EnduranceLogic({ targetSpeed: 8, intensity: 0, reps: 15, duration: 30 });
    for (let i = 0; i < 30 * 60 + 2; i++) {
      e.holding = e.pace < e.zoneCenter;
      e.update(1 / 60);
    }
    expect(e.finished).toBe(true);
    expect(e.segments).toBeGreaterThan(8);
    expect(e.distance).toBeGreaterThan(500);
  });

  it('Dauerhaftes Vollgas erschöpft die Puste', () => {
    const e = new EnduranceLogic({ targetSpeed: 8, intensity: 0.5, reps: 15 });
    e.holding = true;
    for (let i = 0; i < 20 * 60; i++) e.update(1 / 60);
    expect(e.stamina).toBeLessThan(30);
  });
});

describe('Sortier-Minigame', () => {
  it('richtige Zuordnung zählt, Zeitüberschreitung geht weiter', () => {
    const s = new SortingLogic(5, 0.3, 2);
    const first = s.current!;
    expect(s.choose(first.bin)).toBe(true);
    expect(s.correct).toBe(1);
    expect(s.update(10)).toBe('timeout');
    expect(s.index).toBe(2);
  });
});

describe('Laufbahn-Runden', () => {
  it('zählt Runden in beide Richtungen', () => {
    const t = new LapTracker(4);
    expect(t.hit(0)).toBe('start');
    expect(t.hit(1)).toBe('checkpoint');
    expect(t.hit(2)).toBe('checkpoint');
    expect(t.hit(3)).toBe('checkpoint');
    expect(t.hit(0)).toBe('lap');
    expect(t.hit(3)).toBe('checkpoint');
    expect(t.hit(2)).toBe('checkpoint');
    expect(t.hit(1)).toBe('checkpoint');
    expect(t.hit(0)).toBe('lap');
  });

  it('Abkürzen startet die Runde neu', () => {
    const t = new LapTracker(4);
    t.hit(0);
    t.hit(1);
    expect(t.hit(0)).toBe('start');
    expect(t.hit(2)).toBeNull();
  });

  it('vor dem Start zählen andere Checkpoints nicht', () => {
    const t = new LapTracker(4);
    expect(t.hit(2)).toBeNull();
    expect(t.isStarted).toBe(false);
  });
});
