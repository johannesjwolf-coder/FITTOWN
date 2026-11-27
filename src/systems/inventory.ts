/**
 * Inventar: Slots mit Stacks. Alle Funktionen sind rein und validieren ihre Eingaben,
 * damit keine negativen Mengen, Duplikate oder Überläufe entstehen können.
 */
import { ECONOMY_CONFIG } from '../config/balancing';
import { getItem, ITEM_CATEGORY_LABELS } from '../data/items';
import type { Inventory, InventorySlot, ItemCategory } from '../types/game';

export type InvResult = { ok: true; inventory: Inventory } | { ok: false; error: string };

export const createInventory = (slots: number = ECONOMY_CONFIG.inventorySlots): Inventory => ({ slots: Array.from({ length: slots }, () => null) });

const isValidQty = (qty: number) => Number.isInteger(qty) && qty > 0 && qty <= 999;

export function countItem(inv: Inventory, itemId: string): number {
  return inv.slots.reduce((n, s) => n + (s && s.itemId === itemId ? s.qty : 0), 0);
}

export function stackLimit(itemId: string): number {
  const def = getItem(itemId);
  return def ? Math.min(def.stackSize, ECONOMY_CONFIG.maxStack) : 0;
}

/** Wie viele Exemplare passen noch hinein? */
export function capacityFor(inv: Inventory, itemId: string): number {
  const limit = stackLimit(itemId);
  if (limit <= 0) return 0;
  let cap = 0;
  for (const s of inv.slots) {
    if (!s) cap += limit;
    else if (s.itemId === itemId) cap += Math.max(0, limit - s.qty);
  }
  // Nicht stapelbare Einzelstücke (Kleidung/Ausrüstung) dürfen nur einmal besessen werden.
  if (limit === 1) return countItem(inv, itemId) > 0 ? 0 : Math.min(cap, 1);
  return cap;
}

export function addItem(inv: Inventory, itemId: string, qty: number): InvResult {
  if (!getItem(itemId)) return { ok: false, error: 'Unbekannter Gegenstand.' };
  if (!isValidQty(qty)) return { ok: false, error: 'Ungültige Menge.' };
  if (capacityFor(inv, itemId) < qty) return { ok: false, error: 'Dein Inventar ist voll.' };
  const limit = stackLimit(itemId);
  const slots: (InventorySlot | null)[] = inv.slots.map((s) => (s ? { ...s } : null));
  let rest = qty;
  for (const s of slots) {
    if (rest <= 0) break;
    if (s && s.itemId === itemId && s.qty < limit) {
      const add = Math.min(limit - s.qty, rest);
      s.qty += add;
      rest -= add;
    }
  }
  for (let i = 0; i < slots.length && rest > 0; i++) {
    if (!slots[i]) {
      const add = Math.min(limit, rest);
      slots[i] = { itemId, qty: add };
      rest -= add;
    }
  }
  return { ok: true, inventory: { slots } };
}

export function removeItem(inv: Inventory, itemId: string, qty: number): InvResult {
  if (!isValidQty(qty)) return { ok: false, error: 'Ungültige Menge.' };
  if (countItem(inv, itemId) < qty) return { ok: false, error: 'Nicht genug vorhanden.' };
  const slots: (InventorySlot | null)[] = inv.slots.map((s) => (s ? { ...s } : null));
  let rest = qty;
  // Von hinten nehmen, damit volle Stacks vorne bleiben.
  for (let i = slots.length - 1; i >= 0 && rest > 0; i--) {
    const s = slots[i];
    if (s && s.itemId === itemId) {
      const take = Math.min(s.qty, rest);
      s.qty -= take;
      rest -= take;
      if (s.qty <= 0) slots[i] = null;
    }
  }
  return { ok: true, inventory: { slots } };
}

/** Prüft, ob mehrere Items gleichzeitig hineinpassen (für Belohnungen). */
export function canAddAll(inv: Inventory, items: { itemId: string; qty: number }[]): boolean {
  let cur = inv;
  for (const it of items) {
    const r = addItem(cur, it.itemId, it.qty);
    if (!r.ok) return false;
    cur = r.inventory;
  }
  return true;
}

export function addAll(inv: Inventory, items: { itemId: string; qty: number }[]): InvResult {
  let cur = inv;
  for (const it of items) {
    const r = addItem(cur, it.itemId, it.qty);
    if (!r.ok) return r;
    cur = r.inventory;
  }
  return { ok: true, inventory: cur };
}

const CATEGORY_ORDER: ItemCategory[] = ['meal', 'food', 'consumable', 'equipment', 'clothing', 'furniture'];

/** Sortiert nach Kategorie und Name und führt Teil-Stacks zusammen. */
export function sortInventory(inv: Inventory): Inventory {
  const totals = new Map<string, number>();
  for (const s of inv.slots) if (s) totals.set(s.itemId, (totals.get(s.itemId) ?? 0) + s.qty);
  const ids = [...totals.keys()].sort((a, b) => {
    const da = getItem(a);
    const db = getItem(b);
    const ca = CATEGORY_ORDER.indexOf(da?.category ?? 'food');
    const cb = CATEGORY_ORDER.indexOf(db?.category ?? 'food');
    return ca !== cb ? ca - cb : (da?.name ?? a).localeCompare(db?.name ?? b, 'de');
  });
  let out = createInventory(inv.slots.length);
  for (const id of ids) {
    const r = addItem(out, id, totals.get(id)!);
    if (r.ok) out = r.inventory;
  }
  return out;
}

export function usedSlots(inv: Inventory): number {
  return inv.slots.filter(Boolean).length;
}

export const categoryLabel = (c: ItemCategory) => ITEM_CATEGORY_LABELS[c];
