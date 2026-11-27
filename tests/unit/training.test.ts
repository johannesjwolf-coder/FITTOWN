import { describe, expect, it } from 'vitest';
import { beginSet, canStartSet, completeSet, diminishingMultiplier, finishSession } from '../../src/systems/training';
import { freshGame, expectOk } from './helpers';
import type { GameState } from '../../src/types/game';

function doSet(g: GameState, reps: number, loadIndex = 0, exerciseId = 'bench_press') {
  const b = expectOk(beginSet(g, exerciseId, loadIndex));
  const r = completeSet(b.state, { exerciseId, loadIndex, reps, perfect: 0, misses: 8 - reps });
  if ('error' in r) throw new Error(r.error);
  return r;
}

describe('Training', () => {
  it('ein Satz kostet Energie und Regeneration vor dem Minigame', () => {
    const g = freshGame();
    const b = expectOk(beginSet(g, 'bench_press', 0));
    expect(b.state.needs.energy).toBeLessThan(g.needs.energy);
    expect(b.state.needs.regeneration).toBeLessThan(g.needs.regeneration);
    expect(b.state.daily.setsByExercise.bench_press).toBe(1);
  });

  it('erschöpft oder ohne Regeneration ist kein Training möglich', () => {
    const g = freshGame();
    expect(canStartSet({ ...g, needs: { ...g.needs, energy: 5 } }, 'bench_press', 0).ok).toBe(false);
    expect(canStartSet({ ...g, needs: { ...g.needs, regeneration: 2 } }, 'bench_press', 0).ok).toBe(false);
  });

  it('gesperrte Lasten erfordern Kraft-Level', () => {
    const g = freshGame();
    expect(canStartSet(g, 'bench_press', 4).ok).toBe(false);
    const strong = { ...g, skills: { ...g.skills, strength: { level: 5, xp: 0 } } };
    expect(canStartSet(strong, 'bench_press', 4).ok).toBe(true);
  });

  it('erfolgreicher Satz gibt XP, Skill- und Muskel-XP und setzt einen Rekord', () => {
    const g = freshGame();
    const r = doSet(g, 8);
    expect(r.outcome.successful).toBe(true);
    expect(r.outcome.xp).toBeGreaterThan(0);
    expect(r.state.skills.strength.xp + (r.state.skills.strength.level - 1) * 1000).toBeGreaterThan(0);
    expect(r.state.muscles.chest.xp).toBeGreaterThan(0);
    expect(r.state.stats.byExercise.bench_press.bestLoad).toBe(20);
    expect(r.outcome.newRecords.map((x) => x.kind)).toContain('load');
    // erster Rekord zählt nicht als "verbessert"
    expect(r.events.some((e) => e.type === 'record_improved')).toBe(false);
  });

  it('mehr Gewicht verbessert den Rekord und löst record_improved aus', () => {
    const r1 = doSet(freshGame(), 8, 0);
    const r2 = doSet(r1.state, 8, 1);
    expect(r2.state.stats.byExercise.bench_press.bestLoad).toBe(30);
    expect(r2.events.some((e) => e.type === 'record_improved')).toBe(true);
  });

  it('fehlgeschlagener Satz gibt keinen Rekord', () => {
    const r = doSet(freshGame(), 2);
    expect(r.outcome.successful).toBe(false);
    expect(r.state.stats.byExercise.bench_press.bestLoad).toBe(0);
  });

  it('Anti-Farming: XP sinken nach vielen Sätzen derselben Übung', () => {
    expect(diminishingMultiplier(1)).toBe(1);
    expect(diminishingMultiplier(5)).toBe(0.5);
    expect(diminishingMultiplier(9)).toBe(0.1);
    let g = freshGame();
    g = { ...g, needs: { energy: 100, satiety: 100, regeneration: 100, wellbeing: 50 } };
    const first = doSet(g, 8);
    let s = first.state;
    let last = first;
    for (let i = 0; i < 8; i++) {
      s = { ...s, needs: { energy: 100, satiety: 100, regeneration: 100, wellbeing: 50 } };
      last = doSet(s, 8);
      s = last.state;
    }
    expect(last.outcome.xp).toBeLessThan(first.outcome.xp * 0.2);
  });

  it('Trainingseinheit zählt nur mit mindestens einem erfolgreichen Satz', () => {
    const g = freshGame();
    expect(expectOk(finishSession(g, 'bench_press', 0, 2)).events).toHaveLength(0);
    const r = expectOk(finishSession(g, 'bench_press', 1, 2));
    expect(r.events[0].type).toBe('training_session_completed');
    expect(r.state.stats.totalSessions).toBe(1);
  });

  it('Laufband: Distanz-Rekord', () => {
    const g = freshGame();
    const b = expectOk(beginSet(g, 'treadmill', 0));
    const r = completeSet(b.state, { exerciseId: 'treadmill', loadIndex: 0, reps: 12, perfect: 0, misses: 3, distance: 1500, zoneRatio: 0.8 });
    if ('error' in r) throw new Error();
    expect(r.state.stats.byExercise.treadmill.bestDistance).toBe(1500);
    expect(r.state.muscles.legs.xp).toBeGreaterThan(0);
  });
});
