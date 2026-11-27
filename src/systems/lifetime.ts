/**
 * Lebenslange Zähler aus Spielereignissen (für Karriere, Achievements, Profil).
 */
import { getItem } from '../data/items';
import type { GameEvent, GameState, LifetimeStats } from '../types/game';

export function applyLifetime(state: GameState, events: GameEvent[]): GameState {
  if (!events.length) return state;
  const l: LifetimeStats = { ...state.lifetime };
  let changed = false;
  for (const e of events) {
    changed = true;
    switch (e.type) {
      case 'meal_cooked':
        l.mealsCooked++;
        if (!l.recipesCooked.includes(e.recipeId)) l.recipesCooked = [...l.recipesCooked, e.recipeId];
        break;
      case 'meal_eaten':
        l.mealsEaten++;
        break;
      case 'item_bought':
        l.itemsBought += e.qty;
        l.coinsSpent += (getItem(e.itemId)?.price ?? 0) * e.qty;
        break;
      case 'shift_completed':
        l.shifts++;
        if (e.perfect) l.perfectShifts++;
        break;
      case 'coins_earned':
        l.coinsEarned += e.amount;
        break;
      case 'stretched':
        l.stretches++;
        break;
      case 'bench_rested':
        l.benchRests++;
        break;
      case 'napped':
        l.naps++;
        break;
      case 'slept':
        l.sleeps++;
        l.daysPlayed++;
        break;
      case 'npc_talked':
        l.npcsTalked++;
        break;
      case 'quest_claimed':
        if (e.daily) l.dailyQuestsClaimed++;
        else l.questsClaimed++;
        break;
      case 'training_set_completed':
        l.perfectReps += e.perfect ?? 0;
        break;
      default:
        changed = changed && true;
    }
  }
  return changed ? { ...state, lifetime: l } : state;
}
