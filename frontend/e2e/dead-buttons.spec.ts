/**
 * Dead-button audit (Part 24): every major CTA navigates to the right
 * route with state transfer — no 404, no 500, no console exception.
 */
import { test, expect, type Page } from '@playwright/test';

test.setTimeout(300_000);

const failures: string[] = [];

async function customer(page: Page) {
  const username = `dead_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const password = 'disposable-dead-test';
  const registered = await page.request.post('/api/v1/auth/register/customer', { data: { username, password } });
  expect(registered.ok()).toBeTruthy();
  const login = await page.request.post('/api/v1/auth/token', { form: { username, password } });
  expect(login.ok()).toBeTruthy();
  const token = (await login.json()).access_token;
  await page.addInitScript((t) => localStorage.setItem('p088_token', t), token);
  return token;
}

async function watch(page: Page, errors: string[]) {
  page.on('pageerror', (err) => errors.push(`pageerror: ${String(err).slice(0, 160)}`));
  page.on('response', (res) => {
    if (res.status() >= 500) errors.push(`http ${res.status()}: ${res.url().slice(0, 120)}`);
  });
}

async function expectLive(page: Page, name: string) {
  await expect(page.getByRole('heading', { name: /không có trong showroom/ })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  void name;
}

test('header, home and detail CTAs all land correctly', async ({ page }) => {
  const errors: string[] = [];
  await watch(page, errors);
  await page.goto('/');

  await page.getByRole('link', { name: 'So sánh' }).first().click();
  await expect(page).toHaveURL(/\/compare/, { timeout: 15_000 });
  await expectLive(page, 'header-compare');

  await page.goto('/');
  await page.getByRole('link', { name: 'Ước tính chi phí' }).first().click();
  await expect(page).toHaveURL(/\/tco/, { timeout: 15_000 });
  await expectLive(page, 'header-tco');

  await page.goto('/compare');
  await page.getByRole('button', { name: 'Chọn xe', exact: true }).click();
  const picker = page.getByRole('dialog');
  await picker.locator('#vpc-search').fill('VF 8');
  await picker.locator('.vpc__card').first().click();
  await picker.locator('#vpc-search').fill('VF 6');
  await picker.locator('.vpc__card').first().click();
  await page.getByRole('button', { name: /^So sánh(?: \(\d+\))?$/ }).click();
  await expect(page).toHaveURL(/\/compare\?ids=/);
  await expectLive(page, 'detail-compare');

  await page.goto('/vehicles/vf8?variant=vf8_eco');
  await page.locator('a[href^="/test-drive?variant="]').first().click();
  await expect(page).toHaveURL(/\/test-drive\?variant=vf8_eco/);
  await expectLive(page, 'detail-drive');

  expect(errors).toEqual([]);
  void failures;
});

test('compare card actions transfer state', async ({ page }) => {
  const errors: string[] = [];
  await watch(page, errors);
  await page.goto('/compare?ids=vf8_eco,vf6_plus');
  await expect(page.locator('.cmp__card')).toHaveCount(2, { timeout: 30_000 });

  await page.locator('.cmp__card').first().getByRole('link', { name: 'Thông tin chi tiết' }).click();
  await expect(page).toHaveURL(/\/vehicles\/vf8\?variant=vf8_eco/);
  await expectLive(page, 'compare-detail');

  await page.goto('/compare?ids=vf8_eco,vf6_plus');
  await expect(page.locator('.cmp__card')).toHaveCount(2, { timeout: 30_000 });
  await page.locator('.cmp__card').first().getByRole('link', { name: 'Đăng ký lái thử' }).click();
  await expect(page).toHaveURL(/\/test-drive\?variant=vf8_eco/);
  await expectLive(page, 'compare-drive');

  expect(errors).toEqual([]);
});

test('recommendation card actions transfer state', async ({ page }) => {
  const errors: string[] = [];
  await watch(page, errors);
  const token = await customer(page);
  await page.request.patch('/api/v1/profile', {
    headers: { Authorization: `Bearer ${token}` },
    data: { budget_max_vnd: 900000000, seat_count: 5 },
  });
  await page.goto('/recommendations');
  await expect(page.getByRole('heading', { name: 'Gợi ý phù hợp với bạn' })).toBeVisible({ timeout: 60_000 });
  const card = page.locator('.reco-card').first();
  await expect(card).toBeVisible();

  await card.getByRole('button', { name: 'Xem chi tiết' }).click();
  await expect(page).toHaveURL(/\/vehicles\//);
  await expectLive(page, 'rec-detail');

  await page.goto('/recommendations');
  await expect(page.locator('.reco-card').first()).toBeVisible({ timeout: 60_000 });
  await page.locator('.reco-card').first().getByRole('button', { name: 'Ước tính chi phí' }).click();
  await expect(page).toHaveURL(/\/tco\?variant=/);
  await expectLive(page, 'rec-tco');

  await page.goto('/recommendations');
  await expect(page.locator('.reco-card').first()).toBeVisible({ timeout: 60_000 });
  await page.locator('.reco-card').first().getByRole('button', { name: 'Đặt lịch lái thử' }).click();
  await expect(page).toHaveURL(/\/test-drive\?variant=/);
  await expectLive(page, 'rec-drive');

  expect(errors).toEqual([]);
});
