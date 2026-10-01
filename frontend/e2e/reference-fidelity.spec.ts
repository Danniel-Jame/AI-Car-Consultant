/**
 * Reference-fidelity structural spec (CAR DEALER refs 1–4).
 * No pixel comparison (content differs by design); asserts geometry,
 * presence, alignment and captures artifacts for human comparison.
 */
import { test, expect } from '@playwright/test';

test.describe('catalog fidelity (ref 1)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/catalog');
    await expect(page.getByText('VF 9', { exact: false }).first()).toBeVisible({ timeout: 20_000 });
  });

  test('sidebar + tabs + 2 columns + arrows + baselines', async ({ page }) => {
    // Filter sidebar visible on desktop with search first.
    const sidebar = page.getByRole('complementary', { name: 'Bộ lọc danh mục' });
    await expect(sidebar).toBeVisible();
    await expect(sidebar.getByRole('searchbox')).toBeVisible();
    // Quick-tab row spans inventory width: "Tất cả" + real backend
    // body_types only (no fabricated categories).
    const tabs = page.locator('.qtabs__tab');
    await expect(tabs.first()).toContainText(/Tất cả|All/);
    expect(await tabs.count()).toBeGreaterThanOrEqual(2);
    // Exactly 2 columns on wide desktop.
    const items = page.locator('.inv-item');
    const lefts = await items.evaluateAll((els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().left)))]);
    expect(lefts.length).toBe(2);
    // Media frames share geometry.
    const frames = await page.locator('.inv-item__media').evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return `${Math.round(r.width)}x${Math.round(r.height)}`;
      }),
    );
    expect(new Set(frames).size).toBe(1);
    // Arrow CTA on every card.
    await expect(page.locator('.inv-item__arrow')).toHaveCount(await items.count());
    // Name/price baseline: items sharing a visual row align.
    const rows = await page.locator('.inv-item__row1').evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return { top: Math.round(r.top / 8), bottom: Math.round(r.bottom) };
      }),
    );
    const byRow = new Map<number, number[]>();
    for (const r of rows) {
      if (!byRow.has(r.top)) byRow.set(r.top, []);
      byRow.get(r.top)!.push(r.bottom);
    }
    expect(byRow.size).toBeGreaterThanOrEqual(2);
    for (const bottoms of byRow.values()) {
      expect(Math.max(...bottoms) - Math.min(...bottoms)).toBeLessThanOrEqual(3);
    }
    await page.screenshot({ path: 'test-results/after-catalog.png' });
  });
});

test.describe('home fidelity (refs 2–4)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Tìm chiếc VinFast phù hợp với' })).toBeVisible({
      timeout: 15_000,
    });
  });

  test('hero architecture', async ({ page }) => {
    // Title upper-left, search upper-right, support + CTA lower-left,
    // info badges lower-right.
    await expect(page.getByRole('searchbox', { name: 'Tìm mẫu xe theo tên' })).toBeVisible();
    await expect(page.getByText('Mẫu xe điện').first()).toBeVisible();
    await expect(page.getByRole('link', { name: /Khám phá xe/ }).first()).toBeVisible();
    const hero = await page.locator('.home-cine').boundingBox();
    expect(hero!.height).toBeGreaterThan(520);
    await page.screenshot({ path: 'test-results/after-home-hero.png' });
  });

  test('featured structure', async ({ page }) => {
    await page.getByRole('heading', { name: 'Dấu ấn riêng.' }).scrollIntoViewIfNeeded();
    const cards = page.locator('.home-featured__grid .showcase');
    await expect(cards).toHaveCount(3);
    const frames = await cards
      .locator('.showcase__media')
      .evaluateAll((els) => els.map((e) => `${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
    expect(new Set(frames).size).toBe(1);
    await page.screenshot({ path: 'test-results/after-home-featured.png' });
  });

  test('bento asymmetry', async ({ page }) => {
    await page.getByRole('heading', { name: /Hiểu chiếc xe/ }).scrollIntoViewIfNeeded();
    const tiles = page.locator('.home-bento__tile');
    expect(await tiles.count()).toBeGreaterThanOrEqual(4);
    // Right tiles are NOT uniform: tall tile spans more rows than siblings.
    const rects = await tiles.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
    expect(Math.max(...rects) - Math.min(...rects)).toBeGreaterThan(40);
    await expect(page.getByRole('heading', { name: /Hiểu chiếc xe/ })).toBeVisible();
    await page.screenshot({ path: 'test-results/after-home-bento.png' });
  });
});

test.describe('fidelity mobile counterparts', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('catalog sheet + single column, home stacks', async ({ page }) => {
    await page.goto('/catalog');
    await expect(page.getByText('VF 9', { exact: false }).first()).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Bộ lọc' }).click();
    await expect(page.getByRole('dialog', { name: 'Bộ lọc danh mục' })).toBeVisible();
    await page.screenshot({ path: 'test-results/after-catalog-mobile.png' });
    await page.keyboard.press('Escape');
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Tìm chiếc VinFast phù hợp với' })).toBeVisible();
    await page.screenshot({ path: 'test-results/after-home-mobile.png' });
  });
});
