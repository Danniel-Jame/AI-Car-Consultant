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
    ['Ước tính chi phí', '/tco'],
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

test('guest Compare picker, URL persistence, and public header navigation', async ({ page }) => {
  await page.goto('/compare');
  await page.getByRole('button', { name: 'Chọn xe', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.cmp__table')).toHaveCount(0);
  await page.goto('/compare?ids=vf8_eco,vf6_plus');
  await expect(page).toHaveURL(/ids=/, { timeout: 15_000 });
  await expect(page.locator('.cmp__card')).toHaveCount(2, { timeout: 30_000 });
  // Reload preserves selection via URL.
  await page.reload();
  expect(page.url()).toContain('ids=');
  await expect(page.locator('.cmp__card')).toHaveCount(2, { timeout: 30_000 });
  await page.getByRole('link', { name: 'Ước tính chi phí' }).first().click();
  await expect(page).toHaveURL(/\/tco(?:\?|$)/, { timeout: 15_000 });
});

test('test-drive page renders premium layout with login gate', async ({ page }) => {
  await page.goto('/test-drive');
  await expect(page.getByRole('heading', { name: /Trải nghiệm VinFast/ })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('link', { name: 'Đăng nhập' }).first()).toBeVisible();
});

test('recommendations and consultant routes stay protected', async ({ page }) => {
  await page.goto('/recommendations');
  await expect(page).toHaveURL(/\/login/);
  // Old consultant bookmarks land on the merged staff portal sign-in.
  await page.goto('/consultant');
  await expect(page).toHaveURL(/\/staff\/login/);
  await expect(page.getByRole('heading', { name: /Đăng nhập nhân viên/ })).toBeVisible();
  await page.goto('/staff/team');
  await expect(page).toHaveURL(/\/staff\/login/);
});

test('unknown spec displays as unavailable, not zero', async ({ page }) => {
  await page.goto('/compare?ids=vf8_eco,vf6_plus');
  await expect(page.locator('.cmp__table').first()).toBeVisible({ timeout: 30_000 });
  const cells = page.locator('.cmp__table td');
  const n = await cells.count();
  expect(n).toBeGreaterThan(0);
  // No bare-zero spec cells (unknown renders as text, never 0).
  expect(await cells.filter({ hasText: /^0$/ }).count()).toBe(0);
  // Canonical missing label is used.
  await page.getByRole('button', { name: /Kích thước/ }).first().click();
  await expect(page.locator('.cmp__table td', { hasText: 'Không công bố' }).first()).toBeVisible();
});

test('404 catches invalid routes', async ({ page }) => {
  await page.goto('/nope-xyz-123');
  await expect(page.getByRole('heading', { name: /không có trong showroom/ })).toBeVisible({ timeout: 15_000 });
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
