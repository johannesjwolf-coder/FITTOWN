import { expect, test } from '@playwright/test';
import { freshStart, game, hold, newGameViaUi, pos, travel, waitForWorld } from './helpers';

test.describe('FitTown – Desktop', () => {
  test.beforeEach(async ({ page }) => {
    await freshStart(page);
  });

  test('Hauptmenü: Fortsetzen nur mit gültigem Spielstand, Version sichtbar', async ({ page }) => {
    await expect(page.getByRole('button', { name: /Spiel fortsetzen/ })).toBeDisabled();
    await expect(page.getByText(/^v\d+\.\d+\.\d+$/)).toBeVisible();
    await page.getByRole('button', { name: /Credits/ }).click();
    await expect(page.getByText(/Open Font License/i).first()).toBeVisible();
  });

  test('Neues Spiel mit Charaktereditor startet die Welt mit HUD', async ({ page }) => {
    await page.getByRole('button', { name: /Neues Spiel/ }).click();
    await page.getByPlaceholder('Alex').fill('Robin');
    await page.getByRole('button', { name: 'Zufällig' }).click();
    await page.getByRole('button', { name: /Los geht/ }).click();
    await waitForWorld(page);
    await expect(page.locator('canvas').first()).toBeVisible();
    const g = await game(page);
    expect(g.player.name).toBe('Robin');
    expect(g.player.coins).toBe(250);
    expect(g.world.mapId).toBe('home');
    await expect(page.getByText('Tag 1').first()).toBeVisible();
  });

  test('Bewegung, Kollision und Kartenwechsel', async ({ page }) => {
    await newGameViaUi(page);
    const p0 = await pos(page);
    await hold(page, 'KeyD', 700);
    const p1 = await pos(page);
    expect(p1.x).toBeGreaterThan(p0.x);
    // Gegen die Rückwand laufen: y bleibt im begehbaren Bereich
    await hold(page, 'KeyW', 2500);
    const p2 = await pos(page);
    expect(p2.y).toBeGreaterThanOrEqual(96);
    // Zur Tür und hinaus in die Stadt
    await travel(page, 'home', 'door');
    await hold(page, 'KeyS', 1200);
    await expect.poll(async () => (await pos(page)).mapId, { timeout: 15_000 }).toBe('town');
  });

  test('Einkaufen, Kochen und Essen sind verbunden', async ({ page }) => {
    await newGameViaUi(page);
    await travel(page, 'market', 'door');
    await page.evaluate(() => (window as any).__fittown.ui.getState().openPanel({ id: 'shop', shopCategory: 'cool' }));
    const eggs = page.locator('li.shop-row', { hasText: 'Eier' });
    await eggs.getByRole('button', { name: /Kaufen ·/ }).click();
    await page.getByRole('button', { name: /Kaufen \(−/ }).click();
    await expect.poll(async () => (await game(page)).player.coins).toBeLessThan(250);
    await page.getByRole('tab', { name: /Obst & Gemüse/ }).click();
    const veg = page.locator('li.shop-row', { hasText: 'Gemüse' });
    await veg.first().getByRole('button', { name: /Kaufen ·/ }).click();
    await page.getByRole('button', { name: /Kaufen \(−/ }).click();
    await page.keyboard.press('Escape');
    // Genug Eier sicherstellen und kochen
    await page.evaluate(() => (window as any).__fittown.game.getState().buy('eggs', 2));
    await travel(page, 'home', 'door');
    await page.evaluate(() => (window as any).__fittown.ui.getState().openPanel({ id: 'kitchen', kitchenTab: 'cook' }));
    const omelette = page.locator('li.recipe-card', { hasText: 'Omelett' });
    await omelette.getByRole('button', { name: 'Kochen' }).click();
    await expect.poll(async () => (await game(page)).quests.q_first_meal.status).toBe('completed');
    const g = await game(page);
    const meals = g.inventory.slots.filter((s: any) => s && ['omelette', 'yogurt_fruit', 'oatmeal_fruit'].includes(s.itemId));
    expect(meals.length).toBeGreaterThan(0);
    expect(g.quests.q_first_meal.status).toBe('completed');
    const sat = g.needs.satiety;
    await page.evaluate((id) => (window as any).__fittown.game.getState().useItem(id), meals[0].itemId);
    expect((await game(page)).needs.satiety).toBeGreaterThan(sat);
  });

  test('Training: Minigame-Satz verbraucht Energie und gibt XP', async ({ page }) => {
    await newGameViaUi(page);
    await travel(page, 'gym', 'door');
    await page.evaluate(() => (window as any).__fittown.ui.getState().openPanel({ id: 'training', exerciseId: 'bench_press' }));
    const energy = (await game(page)).needs.energy;
    await page.getByRole('button', { name: /Satz starten/ }).click();
    await expect.poll(() => page.evaluate(() => Boolean((window as any).__fittown.ui.getState().minigame))).toBe(true);
    await page.waitForTimeout(1600);
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press('Space');
      await page.waitForTimeout(650);
    }
    await page.waitForTimeout(600);
    await page.keyboard.press('Space');
    await expect.poll(() => page.evaluate(() => Boolean((window as any).__fittown.ui.getState().minigame)), { timeout: 15_000 }).toBe(false);
    const g = await game(page);
    expect(g.needs.energy).toBeLessThan(energy);
    expect(g.stats.totalSets).toBe(1);
    await page.getByRole('button', { name: /Training beenden/ }).click();
  });

  test('Quest-Belohnung wird genau einmal vergeben', async ({ page }) => {
    await newGameViaUi(page);
    await page.evaluate(() => (window as any).__fittown.game.getState().buy('fruit', 3));
    const coins = (await game(page)).player.coins;
    await page.keyboard.press('KeyQ');
    const claim = page.getByRole('button', { name: 'Belohnung abholen' }).first();
    await claim.click();
    await expect.poll(async () => (await game(page)).player.coins).toBe(coins + 30);
    expect((await game(page)).quests.q_shopping.status).toBe('claimed');
    await expect(page.getByRole('button', { name: 'Belohnung abholen' })).toHaveCount(0);
  });

  test('Schlafen beendet den Tag', async ({ page }) => {
    await newGameViaUi(page);
    await page.evaluate(() => {
      const s = (window as any).__fittown.game;
      s.setState({ game: { ...s.getState().game, time: { day: 1, minutes: 22 * 60 } } });
      (window as any).__fittown.ui.getState().openPanel({ id: 'bed' });
    });
    await page.getByRole('button', { name: /Schlafen/ }).first().click();
    await expect.poll(async () => (await game(page)).time.day).toBe(2);
    expect((await game(page)).time.minutes).toBe(7 * 60);
  });

  test('Speichern und Fortsetzen nach Neuladen', async ({ page }) => {
    await newGameViaUi(page, 'Sam');
    await page.evaluate(() => (window as any).__fittown.game.getState().buy('bread', 2));
    await page.evaluate(() => (window as any).__fittown.game.getState().saveNow());
    const before = await game(page);
    await page.goto('/?debug');
    const cont = page.getByRole('button', { name: /Spiel fortsetzen/ });
    await expect(cont).toBeEnabled();
    await cont.click();
    await waitForWorld(page);
    const after = await game(page);
    expect(after.player.name).toBe('Sam');
    expect(after.player.coins).toBe(before.player.coins);
    expect(after.inventory).toEqual(before.inventory);
  });

  test('Pause-Menü stoppt die Welt und führt zurück ins Hauptmenü', async ({ page }) => {
    await newGameViaUi(page);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: /Weiterspielen/ })).toBeVisible();
    const t0 = (await game(page)).time.minutes;
    await page.waitForTimeout(2500);
    expect((await game(page)).time.minutes).toBe(t0);
    await page.getByRole('button', { name: /Hauptmenü/ }).click();
    const cont = page.getByRole('button', { name: /Spiel fortsetzen/ });
    await expect(cont).toBeEnabled();
    // Zurück ins Spiel: keine Fehler durch alte Phaser-Instanzen
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await cont.click();
    await waitForWorld(page);
    await hold(page, 'KeyD', 400);
    expect(errors).toEqual([]);
    expect(await page.locator('#game-container canvas').count()).toBe(1);
  });
});
