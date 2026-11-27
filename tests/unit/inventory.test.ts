import { describe, expect, it } from 'vitest';
import { addItem, capacityFor, countItem, createInventory, removeItem, sortInventory, canAddAll } from '../../src/systems/inventory';

describe('Inventar', () => {
  it('stapelt gleiche Items und respektiert Stackgrössen', () => {
    let inv = createInventory(3);
    const r1 = addItem(inv, 'fruit', 60);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    inv = r1.inventory;
    const r2 = addItem(inv, 'fruit', 60);
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(countItem(r2.inventory, 'fruit')).toBe(120);
    expect(r2.inventory.slots.filter(Boolean)).toHaveLength(2);
  });

  it('lehnt Überlauf ab, ohne den Zustand zu verändern', () => {
    const inv = createInventory(1);
    const r = addItem(inv, 'fruit', 100);
    expect(r.ok).toBe(false);
    expect(countItem(inv, 'fruit')).toBe(0);
  });

  it('verhindert negative und ungültige Mengen', () => {
    const inv = createInventory(5);
    expect(addItem(inv, 'fruit', -3).ok).toBe(false);
    expect(addItem(inv, 'fruit', 0).ok).toBe(false);
    expect(addItem(inv, 'fruit', 1.5).ok).toBe(false);
    expect(addItem(inv, 'unbekannt', 1).ok).toBe(false);
    expect(removeItem(inv, 'fruit', 1).ok).toBe(false);
  });

  it('entfernt über mehrere Stacks und leert Slots', () => {
    let inv = createInventory(4);
    const a = addItem(inv, 'rice', 150);
    if (!a.ok) throw new Error();
    inv = a.inventory;
    const r = removeItem(inv, 'rice', 120);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(countItem(r.inventory, 'rice')).toBe(30);
    expect(r.inventory.slots.filter(Boolean)).toHaveLength(1);
  });

  it('erlaubt Einzelstücke (Kleidung/Ausrüstung) nur einmal – keine Duplikate', () => {
    let inv = createInventory(5);
    expect(capacityFor(inv, 'gym_gloves')).toBe(1);
    expect(addItem(inv, 'gym_gloves', 2).ok).toBe(false);
    const r = addItem(inv, 'gym_gloves', 1);
    if (!r.ok) throw new Error();
    inv = r.inventory;
    expect(addItem(inv, 'gym_gloves', 1).ok).toBe(false);
    expect(canAddAll(inv, [{ itemId: 'gym_gloves', qty: 1 }])).toBe(false);
  });

  it('sortiert nach Kategorie und führt Teilstacks zusammen', () => {
    let inv = createInventory(6);
    inv.slots[0] = { itemId: 'fruit', qty: 3 };
    inv.slots[3] = { itemId: 'omelette', qty: 1 };
    inv.slots[5] = { itemId: 'fruit', qty: 4 };
    inv = sortInventory(inv);
    expect(inv.slots[0]).toEqual({ itemId: 'omelette', qty: 1 });
    expect(inv.slots[1]).toEqual({ itemId: 'fruit', qty: 7 });
    expect(inv.slots.filter(Boolean)).toHaveLength(2);
  });
});
