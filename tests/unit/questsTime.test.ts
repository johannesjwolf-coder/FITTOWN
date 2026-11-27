import { describe, expect, it } from 'vitest';
import { applyQuestEvents, claimQuest, claimDailyQuest, generateDailyQuests } from '../../src/systems/quests';
import { advanceTime, detectTimeSignals, sleepUntilMorning, canSleepNow } from '../../src/systems/time';
import { addPlayerXp, xpToNext } from '../../src/systems/progression';
import { talkToNpc } from '../../src/systems/npcs';
import { freshGame, expectOk } from './helpers';

describe('Quests', () => {
  it('Ereignisse erhöhen den Fortschritt und schliessen Quests ab', () => {
    let g = freshGame();
    g = applyQuestEvents(g, [{ type: 'item_bought', itemId: 'rice', qty: 2 }]);
    expect(g.quests.q_shopping.progress[0]).toBe(2);
    expect(g.quests.q_shopping.status).toBe('active');
    g = applyQuestEvents(g, [{ type: 'item_bought', itemId: 'tofu', qty: 5 }]);
    expect(g.quests.q_shopping.progress[0]).toBe(3);
    expect(g.quests.q_shopping.status).toBe('completed');
  });

  it('Belohnung wird genau einmal vergeben', () => {
    let g = freshGame();
    g = applyQuestEvents(g, [{ type: 'meal_cooked', recipeId: 'omelette' }]);
    const coins = g.player.coins;
    const r = expectOk(claimQuest(g, 'q_first_meal'));
    expect(r.state.player.coins).toBe(coins + 35);
    expect(r.state.quests.q_first_meal.status).toBe('claimed');
    expect(claimQuest(r.state, 'q_first_meal').ok).toBe(false);
    // Weitere Ereignisse ändern abgeholte Quests nicht mehr
    const after = applyQuestEvents(r.state, [{ type: 'meal_cooked', recipeId: 'omelette' }]);
    expect(after.quests.q_first_meal.status).toBe('claimed');
  });

  it('nicht abgeschlossene Quests können nicht abgeholt werden', () => {
    expect(claimQuest(freshGame(), 'q_level5').ok).toBe(false);
  });

  it('Folgequest wird nach Voraussetzung freigeschaltet', () => {
    let g = freshGame();
    expect(g.quests.q_personal_record.status).toBe('locked');
    g = applyQuestEvents(g, [{ type: 'training_session_completed', exerciseId: 'bench_press', sets: 1 }]);
    expect(g.quests.q_personal_record.status).toBe('active');
  });

  it('Level-Quest reagiert auf Charakterlevel', () => {
    let g = freshGame();
    let total = 0;
    for (let l = 1; l < 5; l++) total += xpToNext(l);
    g = addPlayerXp(g, total).state;
    expect(g.player.level).toBe(5);
    g = applyQuestEvents(g, []);
    expect(g.quests.q_level5.status).toBe('completed');
  });

  it('Bekanntschaften zählen für "Neue Gesichter"', () => {
    let g = freshGame();
    for (const id of ['mara', 'theo', 'lina']) {
      const r = expectOk(talkToNpc(g, id));
      g = applyQuestEvents(r.state, r.events);
    }
    expect(g.quests.q_meet_people.status).toBe('completed');
  });

  it('tägliche Quests sind deterministisch und erneuern sich', () => {
    const a = generateDailyQuests(3, 'seed');
    const b = generateDailyQuests(3, 'seed');
    expect(a).toEqual(b);
    expect(a).toHaveLength(2);
    expect(new Set(a.map((q) => q.templateId)).size).toBe(2);
  });

  it('Tagesquest abholen nur einmal', () => {
    let g = freshGame();
    const dq = g.dailyQuests.quests[0];
    g = { ...g, dailyQuests: { ...g.dailyQuests, quests: g.dailyQuests.quests.map((q, i) => (i === 0 ? { ...q, status: 'completed' as const, progress: 99 } : q)) } };
    const r = expectOk(claimDailyQuest(g, 0));
    expect(r.state.dailyQuests.quests[0].status).toBe('claimed');
    expect(claimDailyQuest(r.state, 0).ok).toBe(false);
    expect(dq).toBeDefined();
  });
});

describe('Zeit & Schlaf', () => {
  it('Bedürfnisse sinken mit der Zeit, bleiben aber in 0–100', () => {
    const g = freshGame();
    const later = advanceTime(g, 600);
    expect(later.needs.energy).toBeLessThan(g.needs.energy);
    expect(later.needs.satiety).toBeLessThan(g.needs.satiety);
    const extreme = advanceTime(g, 100000);
    for (const v of Object.values(extreme.needs)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(100);
    }
  });

  it('Erinnerung um 23:00 und Erschöpfung um 02:00', () => {
    const g = { ...freshGame(), time: { day: 1, minutes: 22 * 60 + 59 } };
    expect(detectTimeSignals(g, advanceTime(g, 2))).toContain('bedtime_reminder');
    const late = { ...g, time: { day: 1, minutes: 26 * 60 - 1 } };
    expect(detectTimeSignals(late, advanceTime(late, 1))).toContain('collapse');
  });

  it('Schlafen startet einen neuen Tag um 07:00 mit erholter Energie', () => {
    const g0 = freshGame();
    const g = { ...g0, time: { day: 1, minutes: 23 * 60 }, needs: { ...g0.needs, energy: 10, regeneration: 20 }, daily: { ...g0.daily, shiftsDone: 2 } };
    const { state, summary } = sleepUntilMorning(g);
    expect(state.time).toEqual({ day: 2, minutes: 7 * 60 });
    expect(state.needs.energy).toBeGreaterThan(80);
    expect(state.daily.shiftsDone).toBe(0);
    expect(state.dailyQuests.day).toBe(2);
    expect(summary.hours).toBe(8);
    expect(summary.wellRested).toBe(true);
  });

  it('Einschlafen vor Erschöpfung begrenzt die Erholung (kein Tod, keine Sackgasse)', () => {
    const g = { ...freshGame(), time: { day: 1, minutes: 26 * 60 } };
    const { state, summary } = sleepUntilMorning(g, { collapsed: true });
    expect(summary.collapsed).toBe(true);
    expect(state.needs.energy).toBeLessThanOrEqual(60);
    expect(state.time.day).toBe(2);
  });

  it('reguläres Schlafen erst ab 18 Uhr', () => {
    expect(canSleepNow(12 * 60)).toBe(false);
    expect(canSleepNow(21 * 60)).toBe(true);
  });
});
