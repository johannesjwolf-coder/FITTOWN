/**
 * Wirtschaft: Kaufen und Coins verdienen. Jede Transaktion ist atomar und validiert.
 */
import { getItem } from '../data/items';
import type { GameState, Result } from '../types/game';
import { addItem } from './inventory';

export const MAX_PURCHASE_QTY = 20;

export function purchaseTotal(itemId: string, qty: number): number {
  const def = getItem(itemId);
  return def ? def.price * qty : 0;
}

export function buyItem(state: GameState, itemId: string, qty: number): Result {
  const def = getItem(itemId);
  if (!def || def.price <= 0) return { ok: false, error: 'Dieser Artikel ist nicht im Sortiment.' };
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_PURCHASE_QTY) return { ok: false, error: 'Ungültige Menge.' };
  const total = def.price * qty;
  if (state.player.coins < total) return { ok: false, error: `Nicht genug Coins (benötigt: ${total}).` };
  const inv = addItem(state.inventory, itemId, qty);
  if (!inv.ok) return { ok: false, error: inv.error };
  return {
    ok: true,
    state: { ...state, inventory: inv.inventory, player: { ...state.player, coins: state.player.coins - total } },
    events: [{ type: 'item_bought', itemId, qty }],
    message: `${qty}× ${def.name} gekauft (−${total} Coins)`,
  };
}

/** Coins gutschreiben (z. B. Lohn). Negative Beträge sind nicht erlaubt. */
export function earnCoins(state: GameState, amount: number): Result {
  if (!Number.isFinite(amount) || amount < 0) return { ok: false, error: 'Ungültiger Betrag.' };
  const a = Math.round(amount);
  return {
    ok: true,
    state: { ...state, player: { ...state.player, coins: state.player.coins + a } },
    events: a > 0 ? [{ type: 'coins_earned', amount: a }] : [],
  };
}
