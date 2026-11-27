/**
 * Integrationstest des kompletten Gameplay-Loops über den zentralen Store:
 * Einkaufen → Kochen → Essen → Trainieren → Quest-Belohnung → Schlafen → Speichern → Laden.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { useGameStore } from '../../src/stores/gameStore';
import { useUiStore } from '../../src/stores/uiStore';
import { saveService } from '../../src/services/saveService';
import { DEFAULT_APPEARANCE } from '../../src/data/appearance';
import { countItem } from '../../src/systems/inventory';

const s = () => useGameStore.getState();
const g = () => s().game!;

describe('Gameplay-Loop (Store)', () => {
  beforeEach(async () => {
    await saveService.deleteSave();
    s().startNewGame('Loop', DEFAULT_APPEARANCE);
  });

  it('alle Systeme sind miteinander verbunden', async () => {
    const coins0 = g().player.coins;
    // Einkaufen
    expect(s().buy('eggs', 2)).toBe(true);
    expect(s().buy('vegetables', 1)).toBe(true);
    expect(g().player.coins).toBe(coins0 - 2 * 7 - 10);
    expect(g().quests.q_shopping.status).toBe('completed');
    // Kochen
    expect(s().cook('omelette')).toBe(true);
    expect(countItem(g().inventory, 'eggs')).toBe(0);
    expect(countItem(g().inventory, 'omelette')).toBe(1);
    expect(g().quests.q_first_meal.status).toBe('completed');
    // Essen
    useGameStore.setState({ game: { ...g(), needs: { ...g().needs, satiety: 20 } } });
    expect(s().useItem('omelette')).toBe(true);
    expect(g().needs.satiety).toBeGreaterThan(50);
    // Trainieren
    s().openTraining('bench_press');
    const energyBefore = g().needs.energy;
    const prep = s().prepareSet();
    expect(prep.ok).toBe(true);
    expect(g().needs.energy).toBeLessThan(energyBefore);
    const outcome = s().finishSet({ exerciseId: 'bench_press', loadIndex: 0, reps: 8, perfect: 4, misses: 0 });
    expect(outcome?.successful).toBe(true);
    expect(g().player.xp + g().player.level).toBeGreaterThan(1);
    expect(g().skills.strength.xp + g().skills.strength.level).toBeGreaterThan(1);
    s().endTraining();
    expect(s().activeTraining).toBeNull();
    expect(g().stats.totalSessions).toBe(1);
    expect(g().quests.q_first_workout.status).toBe('completed');
    expect(g().quests.q_personal_record.status).toBe('active');
    // Quest-Belohnung (nur einmal)
    const c = g().player.coins;
    expect(s().claimQuest('q_first_workout')).toBe(true);
    expect(g().player.coins).toBe(c + 40);
    expect(s().claimQuest('q_first_workout')).toBe(false);
    expect(g().player.coins).toBe(c + 40);
    // Schlafen
    useGameStore.setState({ game: { ...g(), time: { day: 1, minutes: 22 * 60 } } });
    expect(s().sleep()).toBe(true);
    expect(g().time).toEqual({ day: 2, minutes: 7 * 60 });
    expect(useUiStore.getState().sleepSummary?.newDay).toBe(2);
    // Speichern & Laden
    expect(await s().saveNow()).toBe(true);
    const snapshot = g();
    const loaded = await saveService.load();
    expect(loaded.ok).toBe(true);
    if (loaded.ok) expect(loaded.state).toEqual(snapshot);
  });

  it('bei 0 Coins bleibt das Spiel spielbar (Gratis-Mahlzeit, Schlaf, Job)', () => {
    useGameStore.setState({ game: { ...g(), player: { ...g().player, coins: 0 }, time: { day: 1, minutes: 9 * 60 } } });
    expect(s().buy('fruit', 1)).toBe(false);
    expect(s().takeFreeMeal()).toBe(true);
    expect(s().useItem('porridge')).toBe(true);
    expect(s().finishShift(15, 20)).toBe(true);
    expect(g().player.coins).toBeGreaterThan(0);
    expect(s().nap()).toBe(true);
  });

  it('Kleidung aus Quest-Belohnung kann angezogen werden, gesperrte nicht', () => {
    expect(s().changeOutfit({ ...g().player.appearance, top: 'hoodie' })).toBe(false);
    useGameStore.setState({ game: { ...g(), quests: { ...g().quests, q_park_jog: { status: 'completed', progress: [1] } } } });
    expect(s().claimQuest('q_park_jog')).toBe(true);
    expect(s().useItem('cloth_runners')).toBe(true);
    expect(g().player.appearance.shoes).toBe('runners');
  });
});
