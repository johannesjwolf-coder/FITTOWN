import { describe, expect, it } from 'vitest';
import { buyItem, earnCoins } from '../../src/systems/economy';
import { countItem } from '../../src/systems/inventory';
import { completeShift, canStartShift, shiftPay } from '../../src/systems/jobs';
import { freshGame, expectOk } from './helpers';

describe('Wirtschaft', () => {
  it('Kauf zieht Coins ab und legt Ware ins Inventar', () => {
    const g = freshGame();
    const r = expectOk(buyItem(g, 'chicken', 2));
    expect(r.state.player.coins).toBe(g.player.coins - 52);
    expect(countItem(r.state.inventory, 'chicken')).toBe(2);
    expect(r.events).toEqual([{ type: 'item_bought', itemId: 'chicken', qty: 2 }]);
  });

  it('lehnt Käufe ohne genug Coins, mit ungültiger Menge oder nicht käufliche Items ab', () => {
    const g = { ...freshGame(), player: { ...freshGame().player, coins: 5 } };
    expect(buyItem(g, 'chicken', 1).ok).toBe(false);
    expect(buyItem(freshGame(), 'chicken', 0).ok).toBe(false);
    expect(buyItem(freshGame(), 'chicken', -1).ok).toBe(false);
    expect(buyItem(freshGame(), 'omelette', 1).ok).toBe(false);
    expect(buyItem(freshGame(), 'gym_gloves', 1).ok).toBe(false);
  });

  it('volles Inventar: Kauf scheitert atomar (kein Geldverlust)', () => {
    const g = freshGame();
    const full = { ...g, inventory: { slots: g.inventory.slots.map(() => ({ itemId: 'rice', qty: 99 })) } };
    const r = buyItem(full, 'tofu', 1);
    expect(r.ok).toBe(false);
  });

  it('negative Gutschriften sind unmöglich', () => {
    expect(earnCoins(freshGame(), -10).ok).toBe(false);
    const r = expectOk(earnCoins(freshGame(), 30));
    expect(r.events[0]).toEqual({ type: 'coins_earned', amount: 30 });
  });

  it('Schicht: Öffnungszeiten, Lohn und Tageslimit', () => {
    const g = freshGame();
    const early = { ...g, time: { day: 1, minutes: 7 * 60 } };
    expect(canStartShift(early).ok).toBe(false);
    const ok = { ...g, time: { day: 1, minutes: 9 * 60 } };
    const r = expectOk(completeShift(ok, 20, 20));
    expect(r.state.player.coins).toBe(g.player.coins + shiftPay(20, 20));
    expect(r.state.time.minutes).toBe(11 * 60);
    expect(r.events.map((e) => e.type)).toEqual(['shift_completed', 'coins_earned']);
    const r2 = expectOk(completeShift(r.state, 10, 20));
    expect(completeShift(r2.state, 10, 20).ok).toBe(false);
    expect(shiftPay(0, 20)).toBeGreaterThan(0);
  });
});
