import { describe, expect, it } from 'vitest';
import { careerTier, claimMilestone, claimableMilestones, grantTierRewards, nextTierInfo, prestige, selectTitle } from '../../src/systems/career';
import { unlockAchievements } from '../../src/systems/achievements';
import { applyLifetime } from '../../src/systems/lifetime';
import { parseSave, serializeSave } from '../../src/services/saveService';
import { MILESTONES } from '../../src/data/career';
import { freshGame, expectOk } from './helpers';
import type { GameState } from '../../src/types/game';

const withLevel = (g: GameState, level: number): GameState => ({ ...g, player: { ...g.player, level } });

describe('Road to Legend', () => {
  it('Startet als Rookie', () => {
    expect(careerTier(freshGame()).id).toBe('rookie');
  });

  it('Level allein reicht nicht für Bronze – Meilensteine aus zwei Pfaden nötig', () => {
    const g = withLevel(freshGame(), 15);
    expect(careerTier(g).id).toBe('rookie');
    expect(nextTierInfo(g)?.missing.some((m) => m.includes('Meilensteine'))).toBe(true);
    const withMs = { ...g, career: { ...g.career, claimedMilestones: ['str_1', 'end_1'] } };
    expect(careerTier(withMs).id).toBe('bronze');
  });

  it('Meilensteine sind nur in Reihenfolge und bei erfüllten Bedingungen abholbar – genau einmal', () => {
    let g = freshGame();
    expect(claimMilestone(g, 'str_1').ok).toBe(false);
    g = { ...g, stats: { ...g.stats, totalSets: 10 } };
    expect(claimableMilestones(g).map((m) => m.id)).toContain('str_1');
    const coins = g.player.coins;
    g = expectOk(claimMilestone(g, 'str_1')).state;
    expect(g.player.coins).toBe(coins + 40);
    expect(claimMilestone(g, 'str_1').ok).toBe(false);
    // str_3 ist erfüllt, aber str_2 fehlt noch → nicht abholbar
    g = { ...g, stats: { ...g.stats, totalSets: 200 }, skills: { ...g.skills, strength: { level: 6, xp: 0 } } };
    expect(claimableMilestones(g).some((m) => m.id === 'str_3')).toBe(false);
  });

  it('Stufenbelohnungen werden genau einmal vergeben', () => {
    let g = withLevel(freshGame(), 12);
    g = { ...g, career: { ...g.career, claimedMilestones: ['str_1', 'end_1'] } };
    const r1 = grantTierRewards(g);
    expect(r1.newTiers.map((t) => t.id)).toEqual(['bronze']);
    expect(r1.state.unlocks).toContain('style:jersey');
    const r2 = grantTierRewards(r1.state);
    expect(r2.newTiers).toHaveLength(0);
    expect(r2.state.player.coins).toBe(r1.state.player.coins);
  });

  it('jeder Pfad hat 6 Meilensteine mit fortlaufenden Schritten', () => {
    for (const p of ['strength', 'endurance', 'allround', 'lifestyle', 'entrepreneur']) {
      expect(MILESTONES.filter((m) => m.path === p).map((m) => m.step).sort()).toEqual([1, 2, 3, 4, 5, 6]);
    }
  });

  it('Prestige erst als Legend ab Level 100, Fortschritt bleibt erhalten', () => {
    let g = withLevel(freshGame(), 100);
    expect(prestige(g).ok).toBe(false);
    g = { ...g, career: { claimedMilestones: MILESTONES.map((m) => m.id), prestige: 0 } };
    const r = expectOk(prestige(g));
    expect(r.state.career.prestige).toBe(1);
    expect(r.state.player.level).toBe(100);
    expect(r.state.unlocks).toContain('title:prestige_1');
  });

  it('Titel nur wenn freigeschaltet', () => {
    const g = freshGame();
    expect(selectTitle(g, 'fittown_legend').ok).toBe(false);
    expect(expectOk(selectTitle(g, 'rookie')).state.selectedTitle).toBe('rookie');
  });
});

describe('Achievements & Lebenszeit-Zähler', () => {
  it('Ereignisse zählen lebenslang mit', () => {
    let g = freshGame();
    g = applyLifetime(g, [
      { type: 'meal_cooked', recipeId: 'omelette' },
      { type: 'meal_cooked', recipeId: 'omelette' },
      { type: 'item_bought', itemId: 'eggs', qty: 3 },
      { type: 'shift_completed', pay: 50, perfect: true },
      { type: 'training_set_completed', exerciseId: 'bench_press', reps: 8, successful: true, perfect: 5 },
    ]);
    expect(g.lifetime.mealsCooked).toBe(2);
    expect(g.lifetime.recipesCooked).toEqual(['omelette']);
    expect(g.lifetime.itemsBought).toBe(3);
    expect(g.lifetime.coinsSpent).toBe(21);
    expect(g.lifetime.perfectShifts).toBe(1);
    expect(g.lifetime.perfectReps).toBe(5);
  });

  it('Achievements werden einmal freigeschaltet und belohnt', () => {
    let g = { ...freshGame(), stats: { ...freshGame().stats, totalSets: 1 } };
    const r1 = unlockAchievements(g);
    expect(r1.unlocked.map((a) => a.id)).toContain('first_steps');
    g = r1.state;
    const r2 = unlockAchievements(g);
    expect(r2.unlocked).toHaveLength(0);
  });

  it('Online-Achievements brauchen Online-Zähler', () => {
    const g = freshGame();
    expect(unlockAchievements(g, null).unlocked.some((a) => a.id === 'social_butterfly')).toBe(false);
    const counters = { friends: 5, sharedActivities: 0, clubFounded: 0, clubMember: 0, bestLeague: 0, eventsJoined: 0, eventPodiums: 0, challengesWon: 0, onlineChallenges: 0 };
    const r = unlockAchievements(g, counters);
    expect(r.unlocked.some((a) => a.id === 'social_butterfly')).toBe(true);
    expect(r.state.unlocks).toContain('emote:high_five');
  });

  it('Speicherstand Version 1 wird auf Version 2 migriert', () => {
    const g = freshGame();
    const v1: Record<string, unknown> = JSON.parse(JSON.stringify(g));
    for (const k of ['lifetime', 'career', 'achievements', 'selectedTitle', 'visitedPlaces', 'waypoints', 'navTarget']) delete v1[k];
    v1.version = 1;
    const r = parseSave(JSON.stringify({ format: 'fittown-save', version: 1, savedAt: '', state: v1 }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.version).toBe(2);
    expect(r.state.lifetime.daysPlayed).toBe(1);
    expect(r.state.career.claimedMilestones).toEqual([]);
    expect(r.state.unlocks).toContain('title:rookie');
    expect(parseSave(serializeSave(r.state)).ok).toBe(true);
  });
});
