/**
 * Scroll restoration E2E (Part 27, items 30–31).
 * New pathname → new page starts at the top.
 */
import { test, expect } from '@playwright/test';

test.setTimeout(120_000);

test('navigating from a deeply-scrolled page starts the next page at top', async ({ page }) => {
  await page.goto('/vehicles/vf8?variant=vf8_eco');
  await expect(page.getByRole('heading', { name: 'VF 8' }).first()).toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForFunction(() => window.scrollY > 500, null, { timeout: 15_000 });
  // The catalog is reached from the header model menu.
  await page.getByRole('button', { name: 'Mẫu xe' }).click();
  // The menu opens on the line of the model being viewed; pick "all models" first.
  await page.locator('.v-mega__groups').getByRole('button', { name: /Tất cả mẫu xe/ }).click();
  await page.locator('.v-mega').getByRole('link', { name: 'Xem tất cả' }).click();
  await expect(page).toHaveURL(/\/catalog/, { timeout: 15_000 });
  await page.waitForLoadState('networkidle');
  // Settled position must be the top (poll tolerates mid-load layout shifts).
  await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 15_000 }).toBe(0);

  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForFunction(() => window.scrollY > 500, null, { timeout: 15_000 });
  await page.locator('.inv__grid a').first().click();
  await expect(page).toHaveURL(/\/vehicles\//, { timeout: 15_000 });
  await page.waitForLoadState('networkidle');
  await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 15_000 }).toBe(0);
});
