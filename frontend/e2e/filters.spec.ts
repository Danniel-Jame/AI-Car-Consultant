/**
 * Filter matrix against the REAL backend catalog (deterministic data):
 * price / price+seats / price+seats+range / feature / clear-one /
 * clear-all / no-results / reload-from-URL / quick tabs.
 */
import { test, expect } from '@playwright/test';

test.describe('catalog filter matrix', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/catalog');
    await expect(page.getByText('VF 9', { exact: false }).first()).toBeVisible({ timeout: 20_000 });
  });

  test('price preset → chips + URL sync', async ({ page }) => {
    await page.getByRole('button', { name: 'Dưới 900 triệu' }).click();
    await expect(page.getByText('VF 9', { exact: false })).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByText('VF 3', { exact: false }).first()).toBeVisible();
    await expect(page).toHaveURL(/max_price=900000000/);
    await expect(page.locator('.ffilterbar__chip').first()).toBeVisible();
  });

  test('price + seats + range narrows to VF 9 class', async ({ page }) => {
    await page.goto('/catalog?max_price=1500000000&seat_count=7&min_range_km=600');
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
    await page.getByRole('button', { name: filters.features[0].name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`features=${code}`), { timeout: 15_000 });
  });

  test('seat filter is exact, not minimum', async ({ page }) => {
    await page.goto('/catalog?seat_count=2');
    await expect(page.getByText('EC VAN', { exact: false }).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('VF 3', { exact: false })).toHaveCount(0);
    await expect(page.getByText('VF 9', { exact: false })).toHaveCount(0);
    await expect(page).toHaveURL(/seat_count=2/);
    await page.goto('/catalog?seat_count=7');
    await expect(page.getByText('VF 9', { exact: false }).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('VF 8', { exact: false })).toHaveCount(0);
  });

  test('search filters the list and never navigates', async ({ page }) => {
    await page.goto('/catalog');
    await expect(page.getByText('VF 9', { exact: false }).first()).toBeVisible({ timeout: 20_000 });
    await page.getByLabel('Tìm mẫu xe theo tên').fill('VF 3');
    await expect(page).not.toHaveURL(/\/vehicles\//);
    await expect(page.getByText('VF 9', { exact: false })).toHaveCount(0);
    await expect(page.locator('.inv-item__name', { hasText: 'VF 3' }).first()).toBeVisible();
    await page.getByLabel('Tìm mẫu xe theo tên').fill('');
    await expect(page.getByText('VF 9', { exact: false }).first()).toBeVisible();
  });

  test('feature filters support multi-select', async ({ page }) => {
    await page.goto('/catalog');
    await expect(page.getByText('VF 9', { exact: false }).first()).toBeVisible({ timeout: 20_000 });
    const filters = await page.request
      .get('http://127.0.0.1:8000/api/v1/catalog/filters')
      .then((r) => r.json());
    const codes = (filters.features ?? []).slice(0, 2).map((f) => f.code);
    test.skip(codes.length < 2, 'need two backend features');
    await page.getByRole('button', { name: filters.features[0].name, exact: true }).click();
    await page.getByRole('button', { name: filters.features[1].name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`features=.*&features=|features=.*features=`), { timeout: 15_000 });
    await expect(page.locator('.ffilterbar__chip')).toHaveCount(2);
  });

  test('sort control is compact and aligned with the toolbar', async ({ page }) => {
    await page.goto('/catalog');
    const sort = page.locator('.inv__toolbar .inv__sort');
    await expect(sort).toBeVisible({ timeout: 15_000 });
    const box = await sort.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.height).toBeLessThanOrEqual(64);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual((page.viewportSize()?.width ?? 1440) + 1);
    }
    await sort.locator('select').selectOption('price_desc');
    await expect(page).toHaveURL(/sort=price_desc/);
  });

  test('quick tabs set exact filter state', async ({ page }) => {
    // Quick tabs are backend body_types (Tất cả | SUV | …) — only real
    // values from GET /catalog/filters, never fabricated categories.
    const suv = page.getByRole('button', { name: 'SUV' });
    if (await suv.count()) {
      await suv.first().click();
      await expect(page).toHaveURL(/body_type=SUV/, { timeout: 15_000 });
      await expect(page.getByText('VF 3', { exact: false })).toHaveCount(0);
      await page.getByRole('button', { name: 'Tất cả' }).first().click();
      await expect(page).not.toHaveURL(/body_type/);
    } else {
      // No body_types in backend data: only "Tất cả" renders.
      await expect(page.getByRole('button', { name: 'Tất cả' }).first()).toBeVisible();
    }
  });

  test('clear one chip restores results; clear all resets URL', async ({ page }) => {
    await page.goto('/catalog?max_price=500000000&seat_count=5');
    await expect(page.locator('.ffilterbar__chip')).toHaveCount(2, { timeout: 15_000 });
    await page.locator('.ffilterbar__chip').first().getByRole('button').click();
    await expect(page.locator('.ffilterbar__chip')).toHaveCount(1);
    await expect(page).toHaveURL(/seat_count=5/);
    await expect(page).not.toHaveURL(/max_price/);
    await page.getByRole('button', { name: 'Xóa tất cả' }).click();
    await expect(page.locator('.ffilterbar__chip')).toHaveCount(0);
    await expect(page).not.toHaveURL(/max_price|seat_count/);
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
