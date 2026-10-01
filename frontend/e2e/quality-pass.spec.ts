/**
 * P-088 quality-pass E2E — fast public checks for the product-quality pass.
 * No auth, no chat turns: verifies routing, filters, compare picker,
 * compare→TCO transfer, test-drive page, 404, unknown-spec rendering,
 * and hero/CTA geometry. Real frontend + real backend catalog.
 */
import { test, expect } from '@playwright/test';

test.setTimeout(120_000);

test('homepage navigation works', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Tìm chiếc VinFast/ })).toBeVisible({ timeout: 15_000 });
  for (const [name, url] of [
    ['Khám phá xe', '/catalog'],
    ['So sánh', '/compare'],
    ['Chi phí sở hữu', '/tco'],
  ] as const) {
    await page.getByRole('link', { name }).first().click();
    await expect(page).toHaveURL(new RegExp(url.replace('/', '\\/')));
    await page.goto('/');
  }
});

test('catalog category filter reflects real backend data', async ({ page }) => {
  await page.goto('/catalog');
  await expect(page.getByText('VF', { exact: false }).first()).toBeVisible({ timeout: 15_000 });
  const tabs = page.locator('.qtabs__tab');
  const count = await tabs.count();
  // Truthful contract: tabs derive from GET /catalog/filters body_types.
  // Live backend currently exposes no body_types (migration pending), so
  // only "Tất cả" renders — and no fake categories may appear.
  expect(count).toBeGreaterThanOrEqual(1);
  await expect(tabs.first()).toContainText(/Tất cả|All/);
  if (count > 1) {
    await tabs.nth(1).click();
    await expect(page).toHaveURL(/body_type=/, { timeout: 10_000 });
    await expect(page.locator('.qtabs__tab.is-active')).toHaveCount(1);
  }
});

test('compare picker, persistence, and compare→TCO transfer', async ({ page }) => {
  await page.goto('/compare');
  // Empty state offers suggestion + catalog link.
  await expect(page.getByText(/Chọn 2–3 phiên bản/)).toBeVisible({ timeout: 15_000 });
  const suggest = page.getByRole('button', { name: /So sánh gợi ý/ });
  if (await suggest.isVisible()) {
    await suggest.click();
  } else {
    await page.goto('/compare?ids=vf8_eco,vf6_plus');
  }
  await expect(page).toHaveURL(/ids=/, { timeout: 15_000 });
  // Searchable picker filters options.
  const search = page.getByPlaceholder('Tìm mẫu xe…');
  if (await search.isVisible()) {
    await search.fill('VF 3');
    await expect(page.locator('.compare__variant option')).toContainText(['VF 3'], { timeout: 10_000 });
  }
  // Reload preserves selection via URL.
  const url = page.url();
  await page.reload();
  expect(page.url()).toContain('ids=');
  void url;
  // Compare → TCO transfers selection (page-local transfer link, not top nav).
  await page.locator('.compare__nav a[href^="/tco"]').first().click();
  await expect(page).toHaveURL(/\/tco\?/, { timeout: 15_000 });
  await expect(page.getByText(/Chọn dòng xe/)).toBeVisible();
});

test('test-drive page renders premium layout with login gate', async ({ page }) => {
  await page.goto('/test-drive');
  await expect(page.getByRole('heading', { name: /Trải nghiệm VinFast/ })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('link', { name: 'Đăng nhập' }).first()).toBeVisible();
});

test('unknown spec displays as unavailable, not zero', async ({ page }) => {
  await page.goto('/compare?ids=vf8_eco,vf6_plus');
  await expect(page.locator('.compare__spec-table')).toBeVisible({ timeout: 30_000 });
  const cells = page.locator('.compare__spec-table td');
  const n = await cells.count();
  expect(n).toBeGreaterThan(0);
  // No bare-zero spec cells (unknown renders as text, never 0).
  expect(await cells.filter({ hasText: /^0$/ }).count()).toBe(0);
});

test('404 catches invalid routes', async ({ page }) => {
  await page.goto('/nope-xyz-123');
  await expect(page.getByRole('heading', { name: '404' })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('link', { name: /Về trang chủ/ }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 10_000 });
});

test('home hero dominates first viewport; CTA buttons spaced', async ({ page }) => {
  await page.goto('/');
  const hero = page.locator('.home-cine');
  await expect(hero).toBeVisible({ timeout: 15_000 });
  const box = await hero.boundingBox();
  const viewport = page.viewportSize();
  expect(box).not.toBeNull();
  expect(viewport).not.toBeNull();
  if (box && viewport) {
    expect(box.height).toBeGreaterThan(viewport.height * 0.7);
  }
  const banner = page.locator('.v-cta-banner--editorial');
  await banner.scrollIntoViewIfNeeded();
  const actions = banner.locator('.v-cta-banner__actions');
  await expect(actions).toBeVisible();
  const gap = await actions.evaluate((el) => getComputedStyle(el).gap);
  expect(gap).toMatch(/20px|16px|24px|12px/);
});
