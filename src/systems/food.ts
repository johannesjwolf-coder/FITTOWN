/**
 * Essen, Verbrauchsgegenstände und Kochen.
 */
import { ACTIVITY_CONFIG } from '../config/balancing';
import { getItem } from '../data/items';
import { RECIPE_MAP } from '../data/recipes';
import type { GameEvent, GameState, Inventory, NeedsDelta, RecipeDef, Result } from '../types/game';
import { addItem, countItem, removeItem } from './inventory';
import { applyNeedsDelta, scaleDelta } from './needs';
import { addPlayerXp, addSkillXp, cookingMultiplier } from './progression';
import { advanceTime } from './time';

/** Effekte eines essbaren Items (inkl. Kochbonus bei Mahlzeiten). */
export function itemEffects(state: GameState, itemId: string): { effects: NeedsDelta; minutes: number } | null {
  const def = getItem(itemId);
  if (!def) return null;
  if (def.food?.edible) {
    const base: NeedsDelta = {
      satiety: def.food.satiety,
      energy: def.food.energy,
      regeneration: def.food.regeneration,
      wellbeing: def.food.wellbeing,
    };
    const mult = def.category === 'meal' ? cookingMultiplier(state) : 1;
    return { effects: scaleDelta(base, mult), minutes: def.food.eatMinutes };
  }
  if (def.consumable) return { effects: { ...def.consumable.effects }, minutes: def.consumable.minutes };
  return null;
}

export function consumeItem(state: GameState, itemId: string): Result {
  const def = getItem(itemId);
  const fx = itemEffects(state, itemId);
  if (!def || !fx) return { ok: false, error: 'Das kann man nicht essen.' };
  if (countItem(state.inventory, itemId) < 1) return { ok: false, error: 'Nicht im Inventar.' };
  if (def.food && state.needs.satiety >= 98) return { ok: false, error: 'Du bist pappsatt.' };
  const inv = removeItem(state.inventory, itemId, 1);
  if (!inv.ok) return { ok: false, error: inv.error };
  let next: GameState = { ...state, inventory: inv.inventory };
  next = advanceTime(next, fx.minutes);
  next = { ...next, needs: applyNeedsDelta(next.needs, fx.effects) };
  const events: GameEvent[] = [];
  if (def.category === 'meal') {
    events.push({ type: 'meal_eaten', itemId });
    next = { ...next, daily: { ...next.daily, mealsEaten: next.daily.mealsEaten + 1 } };
  }
  return { ok: true, state: next, events, message: `${def.name} ${def.consumable ? 'verbraucht' : 'gegessen'}` };
}

export interface IngredientCheck {
  itemIds: string[];
  qty: number;
  available: number;
  chosen: string | null;
}

/** Prüft Zutaten eines Rezepts. `prefer` wählt bei Alternativen (z. B. tofu). */
export function checkIngredients(inv: Inventory, recipe: RecipeDef, prefer?: string): IngredientCheck[] {
  return recipe.ingredients.map((ing) => {
    const options = prefer && ing.oneOf.includes(prefer) ? [prefer, ...ing.oneOf.filter((i) => i !== prefer)] : ing.oneOf;
    const chosen = options.find((id) => countItem(inv, id) >= ing.qty) ?? null;
    const available = Math.max(...ing.oneOf.map((id) => countItem(inv, id)));
    return { itemIds: ing.oneOf, qty: ing.qty, available, chosen };
  });
}

export function isRecipeUnlocked(state: GameState, recipe: RecipeDef): boolean {
  return state.skills.cooking.level >= recipe.requiredCookingLevel || state.unlocks.includes(`recipe:${recipe.id}`);
}

export function cookRecipe(state: GameState, recipeId: string, prefer?: string): Result {
  const recipe = RECIPE_MAP[recipeId];
  if (!recipe) return { ok: false, error: 'Unbekanntes Rezept.' };
  if (!isRecipeUnlocked(state, recipe)) return { ok: false, error: `Benötigt Kochen Level ${recipe.requiredCookingLevel}.` };
  const checks = checkIngredients(state.inventory, recipe, prefer);
  if (checks.some((c) => !c.chosen)) return { ok: false, error: 'Dir fehlen Zutaten.' };
  let inv = state.inventory;
  for (const c of checks) {
    const r = removeItem(inv, c.chosen!, c.qty);
    if (!r.ok) return { ok: false, error: r.error };
    inv = r.inventory;
  }
  const added = addItem(inv, recipe.resultItemId, 1);
  if (!added.ok) return { ok: false, error: added.error };
  let next: GameState = { ...state, inventory: added.inventory };
  next = advanceTime(next, recipe.minutes);
  next = addSkillXp(next, 'cooking', recipe.cookingXp).state;
  next = addPlayerXp(next, recipe.xp).state;
  return {
    ok: true,
    state: next,
    events: [{ type: 'meal_cooked', recipeId }],
    message: `${getItem(recipe.resultItemId)?.name ?? recipe.name} zubereitet! (+${recipe.cookingXp} Koch-XP)`,
  };
}

/** Gratis-Haferbrei aus dem Vorratsschrank (begrenzt pro Tag). */
export function takeFreeMeal(state: GameState): Result {
  const cfg = ACTIVITY_CONFIG.freeMeal;
  if (state.daily.freeMealsTaken >= cfg.perDay) return { ok: false, error: 'Der Vorrat für heute ist aufgebraucht. Morgen gibt es neuen Haferbrei.' };
  const added = addItem(state.inventory, cfg.itemId, 1);
  if (!added.ok) return { ok: false, error: added.error };
  return {
    ok: true,
    state: { ...state, inventory: added.inventory, daily: { ...state.daily, freeMealsTaken: state.daily.freeMealsTaken + 1 } },
    events: [],
    message: 'Du nimmst eine Portion Haferbrei aus dem Vorrat.',
  };
}
