/**
 * Kleidung & Ausrüstung: Verfügbarkeit von Stilen, Outfit wechseln, Ausrüstung an-/ablegen.
 */
import { CLOTHING_STYLES, isStyleLocked, sanitizeAppearance } from '../data/appearance';
import { getItem, ITEMS } from '../data/items';
import type { Appearance, ClothingSlot, GameState, Result } from '../types/game';
import { countItem } from './inventory';

/** Ein Stil ist verfügbar, wenn er Standard ist, freigeschaltet wurde oder als Kleidungsstück im Inventar liegt. */
export function isStyleAvailable(state: GameState, slot: ClothingSlot, styleId: string): boolean {
  if (!CLOTHING_STYLES[slot].some((s) => s.id === styleId)) return false;
  if (!isStyleLocked(slot, styleId)) return true;
  if (state.unlocks.includes(`style:${styleId}`)) return true;
  return ITEMS.some((i) => i.clothing?.slot === slot && i.clothing.style === styleId && countItem(state.inventory, i.id) > 0);
}

export function changeOutfit(state: GameState, appearance: Appearance): Result {
  const a = sanitizeAppearance(appearance);
  const cur = state.player.appearance;
  // Körperbau und Hautfarbe bleiben (nur im Charaktereditor wählbar)
  a.bodyType = cur.bodyType;
  a.skinTone = cur.skinTone;
  const slots: ClothingSlot[] = ['top', 'bottom', 'shoes', 'accessory'];
  for (const s of slots) if (!isStyleAvailable(state, s, a[s])) return { ok: false, error: 'Dieses Kleidungsstück besitzt du noch nicht.' };
  return { ok: true, state: { ...state, player: { ...state.player, appearance: a } }, events: [], message: 'Neues Outfit angezogen!' };
}

/** Kleidungsstück aus dem Inventar direkt anziehen. */
export function wearClothingItem(state: GameState, itemId: string): Result {
  const def = getItem(itemId);
  if (!def?.clothing) return { ok: false, error: 'Das ist kein Kleidungsstück.' };
  if (countItem(state.inventory, itemId) < 1) return { ok: false, error: 'Nicht im Inventar.' };
  const a = { ...state.player.appearance, [def.clothing.slot]: def.clothing.style };
  return { ok: true, state: { ...state, player: { ...state.player, appearance: a } }, events: [], message: `${def.name} angezogen.` };
}

export function equipItem(state: GameState, itemId: string): Result {
  const def = getItem(itemId);
  if (!def?.equipment) return { ok: false, error: 'Das kann man nicht ausrüsten.' };
  if (countItem(state.inventory, itemId) < 1) return { ok: false, error: 'Nicht im Inventar.' };
  return { ok: true, state: { ...state, equipment: { ...state.equipment, [def.equipment.slot]: itemId } }, events: [], message: `${def.name} ausgerüstet.` };
}

export function unequipItem(state: GameState, itemId: string): Result {
  const def = getItem(itemId);
  if (!def?.equipment) return { ok: false, error: 'Das kann man nicht ablegen.' };
  if (state.equipment[def.equipment.slot] !== itemId) return { ok: false, error: 'Nicht ausgerüstet.' };
  const eq = { ...state.equipment };
  delete eq[def.equipment.slot];
  return { ok: true, state: { ...state, equipment: eq }, events: [], message: `${def.name} abgelegt.` };
}

export const isEquipped = (state: GameState, itemId: string) => Object.values(state.equipment).includes(itemId);
