import { DEFAULT_APPEARANCE } from '../../src/data/appearance';
import { createNewGame } from '../../src/systems/newGame';
import type { GameState } from '../../src/types/game';
import { addItem } from '../../src/systems/inventory';

export function freshGame(): GameState {
  return createNewGame('Testi', DEFAULT_APPEARANCE, new Date('2026-01-01T10:00:00Z'));
}

export function withItems(state: GameState, items: Record<string, number>): GameState {
  let inv = state.inventory;
  for (const [id, qty] of Object.entries(items)) {
    const r = addItem(inv, id, qty);
    if (!r.ok) throw new Error(r.error);
    inv = r.inventory;
  }
  return { ...state, inventory: inv };
}

export function expectOk<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error('Expected ok result, got: ' + JSON.stringify(r));
  return r as Extract<T, { ok: true }>;
}
