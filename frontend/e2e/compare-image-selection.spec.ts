/**
 * Image-first comparison selection (Part 25 regression).
 * The Compare selection workspace is a visual card grid: clicking cards
 * stages them (checkmark + selected state) and one CTA applies the choice.
 */
import { expect, test } from '@playwright/test';

test.setTimeout(120_000);

test('catalog compare mode stages vehicles by their images', async ({ page }) => {
  await page.goto('/catalog');
  await page.locator('.inv-item').first().waitFor({ timeout: 30_000 });
  await page.locator('.inv__head-actions .v-pillbtn').click();

  const images = page.locator('.inv-item__select-image');
  expect(await images.count()).toBeGreaterThanOrEqual(2);
  await images.nth(0).click();
  await expect(images.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(/\/catalog/);

  await images.nth(1).click();
  await expect(images.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.inv__comparebar .v-btn')).toBeEnabled();
  await page.locator('.inv__comparebar .v-btn').click();
  await expect(page).toHaveURL(/\/compare\?ids=/);
  await expect(page.locator('.cmp__card')).toHaveCount(2, { timeout: 30_000 });
});

test('comparison selection grid stages cards then applies via one CTA', async ({ page }) => {
  await page.goto('/compare');
  const tiles = page.locator('.vpc__card');
  await expect(tiles.first()).toBeVisible({ timeout: 15_000 });
  expect(await tiles.count()).toBeGreaterThanOrEqual(2);

  await tiles.nth(0).click();
  await expect(page.locator('.vpc__card.is-selected')).toHaveCount(1);
  // Staging alone does not navigate.
  await expect(page).not.toHaveURL(/ids=/);
  await tiles.nth(1).click();
  await expect(page.locator('.vpc__card.is-selected')).toHaveCount(2);
  await expect(page).not.toHaveURL(/ids=/);

  await page.getByRole('button', { name: 'So sánh', exact: true }).click();
  await expect(page).toHaveURL(/\/compare\?ids=/);
  await expect(page.locator('.cmp__card')).toHaveCount(2, { timeout: 30_000 });
  await expect(page.locator('.cmp__table').first()).toBeVisible();
});
