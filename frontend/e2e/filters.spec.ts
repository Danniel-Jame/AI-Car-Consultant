/**
 * Filter matrix against the REAL backend catalog (deterministic data):
 * price / price+seats / price+seats+range / feature / clear-one /
 * clear-all / no-results / reload-from-URL.
 */
import { test, expect } from '@playwright/test';

test.describe('catalog filter matrix', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/catalog');
    await expect(page.getByText('VF 9', { exact: false }).first()).toBeVisible({ timeout: 20_000 });
  });

  test('price only → chips + URL sync', async ({ page }) => {
    await page.getByRole('toolbar').getByRole('button', { name: 'Giá' }).click();
    // Native range inputs are keyboard/drag operated; the synced number
    // input is the scriptable control for the same backend parameter.
    await page.getByLabel('Tối đa (triệu)').fill('800');
    await page.keyboard.press('Escape');
    await expect(page.getByText('VF 9', { exact: false })).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByText('VF 3', { exact: false }).first()).toBeVisible();
    await expect(page).toHaveURL(/max_price=800000000/);
    await expect(page.locator('.ffilterbar__chip').first()).toBeVisible();
  });

  test('price + seats + range narrows to VF 9 class', async ({ page }) => {
    await page.goto('/catalog?max_price=1500000000&min_seats=7&min_range_km=600');
    await expect(page.getByText('VF 9', { exact: false }).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('VF 3', { exact: false })).toHaveCount(0);
    await expect(page.locator('.ffilterbar__chip')).toHaveCount(3);
  });

  test('feature filter from backend taxonomy', async ({ page }) => {
    const filters = await page.request
      .get('http://127.0.0.1:8000/api/v1/catalog/filters')
      .then((r) => r.json());
    const code = filters.features?.[0]?.code as string | undefined;
    test.skip(!code, 'no backend features to filter by');
    await page.getByRole('toolbar').getByRole('button', { name: 'Tính năng' }).click();
    await page.getByRole('dialog').getByRole('button', { name: filters.features[0].name }).click();
    await expect(page).toHaveURL(new RegExp(`feature=${code}`), { timeout: 15_000 });
  });

  test('clear one chip restores results; clear all resets URL', async ({ page }) => {
    await page.goto('/catalog?max_price=500000000&min_seats=5');
    await expect(page.locator('.ffilterbar__chip')).toHaveCount(2, { timeout: 15_000 });
    await page.locator('.ffilterbar__chip').first().getByRole('button').click();
    await expect(page.locator('.ffilterbar__chip')).toHaveCount(1);
    await expect(page).toHaveURL(/min_seats=5/);
    await expect(page).not.toHaveURL(/max_price/);
    await page.getByRole('button', { name: 'Xóa bộ lọc' }).click();
    await expect(page.locator('.ffilterbar__chip')).toHaveCount(0);
    await expect(page).not.toHaveURL(/max_price|min_seats/);
  });

  test('impossible filter → honest empty state', async ({ page }) => {
    await page.goto('/catalog?max_price=100000000');
    await expect(page.getByText('Không có xe phù hợp')).toBeVisible({ timeout: 15_000 });
  });

  test('reload from URL keeps filters applied', async ({ page }) => {
    await page.goto('/catalog?max_price=700000000');
    await expect(page.getByText('VF 9', { exact: false })).toHaveCount(0, { timeout: 15_000 });
    await page.reload();
    await expect(page.getByText('VF 9', { exact: false })).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByText('VF 6', { exact: false }).first()).toBeVisible();
  });
});
