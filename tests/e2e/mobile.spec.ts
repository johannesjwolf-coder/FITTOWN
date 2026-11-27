import { expect, test } from '@playwright/test';
import { freshStart, newGameViaUi, pos } from './helpers';

test('Mobile: Touch-Joystick bewegt den Charakter, Interaktions-Button ist da', async ({ page }) => {
  await freshStart(page);
  await newGameViaUi(page, 'Touch');
  const stick = page.locator('.joystick-base').first();
  await expect(stick).toBeVisible();
  await expect(page.locator('.interact-btn')).toBeVisible();
  const box = (await stick.boundingBox())!;
  const p0 = await pos(page);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 40, cy, { steps: 4 });
  await page.waitForTimeout(900);
  await page.mouse.up();
  const p1 = await pos(page);
  expect(Math.abs(p1.x - p0.x) + Math.abs(p1.y - p0.y)).toBeGreaterThan(8);
});
