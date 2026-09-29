/**
 * Deterministic visual/layout specs using TEST-ONLY fixtures via route
 * interception. No backend data is asserted here — only geometry,
 * honest unknown-states, and zero/edge rendering.
 */
import { test, expect } from '@playwright/test';
import {
  mockAnalyticsZero,
  mockCatalogAlign,
  mockCompare,
  mockLongChatReply,
} from '../src/test/fixtures/mockE2EData';

test.describe('card alignment (fixture torture set)', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/catalog/vehicles*', (route) => {
      if (route.request().method() === 'GET' && !route.request().url().includes('/parts')) {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockCatalogAlign) });
      }
      return route.continue();
    });
    await page.route('**/api/v1/catalog/filters', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ min_price_vnd: 285_000_000, max_price_vnd: 850_000_000, seat_counts: [4, 5], markets: ['VN'], features: [] }),
      }),
    );
  });

  test('equal heights + CTA baseline + honest unknown', async ({ page }) => {
    await page.goto('/catalog');
    await expect(page.getByText('VF 7 Plus Trần Kính')).toBeVisible({ timeout: 15_000 });
    // Missing range renders honestly, never "0 km".
    await expect(page.getByText('Chưa công bố').first()).toBeVisible();

    const cards = page.locator('.vf-vcard');
    await expect(cards).toHaveCount(3);
    const boxes = await cards.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()));
    const heights = boxes.map((b) => b.height);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(2);

    // CTA buttons share one baseline.
    const ctas = page.getByRole('button', { name: /Khám phá chi tiết/ });
    await expect(ctas).toHaveCount(3);
    const bottoms = await ctas.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().bottom));
    expect(Math.max(...bottoms) - Math.min(...bottoms)).toBeLessThanOrEqual(2);

    // Long name clamps instead of pushing layout.
    const nameBox = await page.getByRole('heading', { name: /VF 7 Plus/ }).boundingBox();
    expect(nameBox!.height).toBeLessThanOrEqual(70);
    await page.screenshot({ path: 'test-results/visual-align.png' });
  });
});

test.describe('compare unknown cell (fixture)', () => {
  test('null battery renders Unknown, units shown', async ({ page }) => {
    await page.route('**/api/v1/compare', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockCompare) }),
    );
    await page.goto('/compare?ids=vf8_eco,vf6_plus');
    await expect(page.getByText('Dung lượng pin').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Chưa công bố').first()).toBeVisible();
    await page.screenshot({ path: 'test-results/visual-compare-unknown.png' });
  });
});

test.describe('long chat reply (fixture)', () => {
  test('long assistant message wraps without overflow', async ({ page }) => {
    // Auth via real backend, chat body from fixture.
    const u = `vis${Date.now().toString(36)}`;
    await page.request.post('http://127.0.0.1:8000/api/v1/auth/register/customer', {
      data: { username: u, password: 'x'.padEnd(9, 'y') },
    });
    const t = await page.request.post('http://127.0.0.1:8000/api/v1/auth/token', {
      form: { username: u, password: 'x'.padEnd(9, 'y') },
    });
    await page.goto('/');
    await page.evaluate((tok) => localStorage.setItem('p088_token', tok), (await t.json()).access_token);
    await page.reload();
    await page.route('**/api/v1/chat', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockLongChatReply) }),
    );
    await page.getByRole('button', { name: /AI Assistant/ }).first().click();
    const input = page.getByPlaceholder('Hỏi về xe VinFast…');
    await input.fill('Tư vấn giúp tôi');
    await input.press('Enter');
    await expect(page.locator('.vf-msg--ai').first()).toBeVisible({ timeout: 15_000 });
    const overflow = await page.evaluate(
      () => document.querySelector('.fchat__body')!.scrollWidth - document.querySelector('.fchat__body')!.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
    await page.screenshot({ path: 'test-results/visual-chat-long.png' });
  });
});

test.describe('zero analytics (fixture)', () => {
  test('all-zero metrics render without NaN or crash', async ({ page }) => {
    const t = await page.request.post('http://127.0.0.1:8000/api/v1/auth/token', {
      form: {
        username: process.env.PLAYWRIGHT_CONSULTANT_USERNAME ?? 'pw_consultant',
        password: process.env.PLAYWRIGHT_CONSULTANT_PASSWORD ?? 'pw-consultant-local-dev-only',
      },
    });
    await page.goto('/consultant/login');
    await page.evaluate((tok) => localStorage.setItem('p088_token', tok), (await t.json()).access_token);
    await page.route('**/api/v1/consultant/analytics/conversion', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockAnalyticsZero) }),
    );
    await page.goto('/consultant/analytics');
    await expect(page.getByRole('heading', { name: /Phân tích/ })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('0%', { exact: false }).first()).toBeVisible();
    const body = await page.locator('main').innerText();
    expect(body).not.toMatch(/NaN/);
    await page.screenshot({ path: 'test-results/visual-analytics-zero.png' });
  });
});
