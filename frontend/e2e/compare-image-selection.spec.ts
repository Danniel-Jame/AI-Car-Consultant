/**
 * Image-first comparison selection (Part 25 regression).
 * The Compare selection workspace is a visual card grid: clicking cards
 * stages them (checkmark + selected state) and one CTA applies the choice.
 */
import { expect, test } from '@playwright/test';

test.setTimeout(120_000);

// The catalog's own compare mode was retired (2026-10-11 catalog refresh);
// vehicles are now staged for comparison in the Compare picker below.

test('comparison selection grid stages cards then applies via one CTA', async ({ page }) => {
  await page.goto('/compare');
  await page.getByRole('button', { name: 'Chọn xe', exact: true }).click();
  const tiles = page.getByRole('dialog').locator('.vpc__card');
  await expect(tiles.first()).toBeVisible({ timeout: 15_000 });
  expect(await tiles.count()).toBeGreaterThanOrEqual(2);

  await tiles.nth(0).click();
  await expect(page.locator('.vpc__card.is-selected')).toHaveCount(1);
  // Staging alone does not navigate.
  await expect(page).not.toHaveURL(/ids=/);
  await tiles.nth(1).click();
  await expect(page.locator('.vpc__card.is-selected')).toHaveCount(2);
  await expect(page).not.toHaveURL(/ids=/);

  await page.getByRole('button', { name: /^So sánh(?: \(\d+\))?$/ }).click();
  await expect(page).toHaveURL(/\/compare\?ids=/);
  await expect(page.locator('.cmp__card')).toHaveCount(2, { timeout: 30_000 });
  await expect(page.locator('.cmp__table').first()).toBeVisible();
});
