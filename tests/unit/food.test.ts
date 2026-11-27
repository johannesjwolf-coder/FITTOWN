import { describe, expect, it } from 'vitest';
import { consumeItem, cookRecipe, takeFreeMeal } from '../../src/systems/food';
import { countItem } from '../../src/systems/inventory';
import { freshGame, withItems, expectOk } from './helpers';

describe('Ernährung & Kochen', () => {
  it('Kochen verbraucht Zutaten, erzeugt die Mahlzeit und gibt Koch-XP', () => {
    const g = withItems(freshGame(), { yogurt: 1 });
    const fruitBefore = countItem(g.inventory, 'fruit');
    const r = expectOk(cookRecipe(g, 'yogurt_fruit'));
    expect(countItem(r.state.inventory, 'yogurt')).toBe(0);
    expect(countItem(r.state.inventory, 'fruit')).toBe(fruitBefore - 1);
    expect(countItem(r.state.inventory, 'yogurt_fruit')).toBe(1);
    expect(r.state.skills.cooking.xp).toBeGreaterThan(0);
    expect(r.state.time.minutes).toBeGreaterThan(g.time.minutes);
    expect(r.events).toEqual([{ type: 'meal_cooked', recipeId: 'yogurt_fruit' }]);
  });

  it('fehlende Zutaten: nichts wird verbraucht', () => {
    const g = freshGame();
    const r = cookRecipe(g, 'omelette');
    expect(r.ok).toBe(false);
  });

  it('gesperrte Rezepte benötigen das Kochlevel', () => {
    const g = withItems(freshGame(), { rice: 1, tofu: 1, vegetables: 1 });
    expect(cookRecipe(g, 'rice_bowl').ok).toBe(false);
    const lvl2 = { ...g, skills: { ...g.skills, cooking: { level: 2, xp: 0 } } };
    const r = expectOk(cookRecipe(lvl2, 'rice_bowl'));
    expect(countItem(r.state.inventory, 'tofu')).toBe(0);
  });

  it('Alternativen (Poulet ODER Tofu) respektieren die Wahl', () => {
    const base = withItems(freshGame(), { rice: 1, tofu: 1, chicken: 1, vegetables: 1 });
    const g = { ...base, skills: { ...base.skills, cooking: { level: 2, xp: 0 } } };
    const r = expectOk(cookRecipe(g, 'rice_bowl', 'tofu'));
    expect(countItem(r.state.inventory, 'tofu')).toBe(0);
    expect(countItem(r.state.inventory, 'chicken')).toBe(1);
  });

  it('Essen einer Mahlzeit erhöht Sättigung und löst meal_eaten aus', () => {
    const g0 = withItems(freshGame(), { omelette: 1 });
    const g = { ...g0, needs: { ...g0.needs, satiety: 20 } };
    const r = expectOk(consumeItem(g, 'omelette'));
    expect(r.state.needs.satiety).toBeGreaterThan(50);
    expect(countItem(r.state.inventory, 'omelette')).toBe(0);
    expect(r.events).toEqual([{ type: 'meal_eaten', itemId: 'omelette' }]);
  });

  it('Rohe Zutaten wie Reis sind nicht essbar', () => {
    const g = withItems(freshGame(), { rice: 1 });
    expect(consumeItem(g, 'rice').ok).toBe(false);
  });

  it('Gratis-Haferbrei ist auf 2 pro Tag begrenzt', () => {
    let g = freshGame();
    g = expectOk(takeFreeMeal(g)).state;
    g = expectOk(takeFreeMeal(g)).state;
    expect(takeFreeMeal(g).ok).toBe(false);
    expect(countItem(g.inventory, 'porridge')).toBe(2);
  });
});
