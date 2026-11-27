import { expect, type Page } from '@playwright/test';

/** Öffnet das Spiel mit Debug-Hooks und leerem Speicher. */
export async function freshStart(page: Page) {
  await page.goto('/?debug');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/?debug');
  await expect(page.getByRole('button', { name: /Neues Spiel/ })).toBeVisible();
}

/** Neues Spiel über die echte UI (Menü → Editor → Welt). */
export async function newGameViaUi(page: Page, name = 'Kim') {
  await page.getByRole('button', { name: /Neues Spiel/ }).click();
  await page.getByPlaceholder('Alex').fill(name);
  await page.getByRole('button', { name: /Los geht/ }).click();
  await waitForWorld(page);
  const skip = page.getByRole('button', { name: 'Überspringen' });
  if (await skip.isVisible().catch(() => false)) await skip.click();
}

export async function waitForWorld(page: Page) {
  await expect.poll(() => page.evaluate(() => Boolean((window as any).__fittown?.bridge.getPosition())), { timeout: 20_000 }).toBe(true);
}

export const pos = (page: Page) => page.evaluate(() => (window as any).__fittown.bridge.getPosition());
export const game = (page: Page) => page.evaluate(() => (window as any).__fittown.game.getState().game);

export async function travel(page: Page, mapId: string, spawn: string) {
  await page.evaluate(([m, s]) => (window as any).__fittown.bridge.requestTravel(m, s), [mapId, spawn]);
  await expect.poll(async () => (await pos(page))?.mapId, { timeout: 15_000 }).toBe(mapId);
  await expect.poll(() => page.evaluate(() => (window as any).__fittown.ui.getState().fading)).toBe(false);
}

export async function hold(page: Page, key: string, ms: number) {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
}
