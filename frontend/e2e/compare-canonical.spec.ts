/**
 * Canonical Compare E2E (Part 27, items 1–14).
 * Real frontend + real backend. No stepper, full schema, honest unknowns.
 */
import { test, expect } from '@playwright/test';

test.setTimeout(120_000);

const IDS2 = 'vf8_eco,vf6_plus';

const tabs = (page) => page.getByRole('tablist').getByRole('tab');

/** Visit every spec tab and gather the row labels each one renders. */
async function collectRowLabels(page): Promise<string[]> {
  await tabs(page).first().waitFor({ timeout: 30_000 });
  const labels: string[] = [];
  const count = await tabs(page).count();
  for (let i = 0; i < count; i++) {
    await tabs(page).nth(i).click();
    await expect(tabs(page).nth(i)).toHaveAttribute('aria-selected', 'true');
    labels.push(...(await page.locator('.cmp__table tbody th').allInnerTexts()));
  }
  return labels;
}

/** Open the tab whose table holds a row containing `text`, and return that row. */
async function showRow(page, text: string) {
  await tabs(page).first().waitFor({ timeout: 30_000 });
  const count = await tabs(page).count();
  for (let i = 0; i < count; i++) {
    await tabs(page).nth(i).click();
    const row = page.locator('.cmp__table tbody tr', { hasText: text });
    if (await row.count()) return row;
  }
  throw new Error(`no compare row contains "${text}"`);
}

test('0 vehicles → selection state, no fake table', async ({ page }) => {
  await page.goto('/compare');
  await expect(page.locator('.cmp__table')).toHaveCount(0);
  await page.getByRole('button', { name: 'Chọn xe', exact: true }).click();
  await expect(page.getByRole('dialog').locator('.vpc__card').first()).toBeVisible({ timeout: 15_000 });
});

test('1 vehicle → selection state, no fake table', async ({ page }) => {
  await page.goto('/compare?ids=vf8_eco');
  await expect(page.locator('.cmp__table')).toHaveCount(0);
});

test('2 vehicles → cards, spec tabs, full schema', async ({ page }) => {
  await page.goto(`/compare?ids=${IDS2}`);
  await expect(page.locator('.cmp__card')).toHaveCount(2, { timeout: 30_000 });
  const rightVehicle = await page.locator('.cmp__card').nth(1).boundingBox();
  const chooseVehicle = await page.locator('.cmp__add-card').boundingBox();
  expect(rightVehicle).not.toBeNull();
  expect(chooseVehicle).not.toBeNull();
  expect(chooseVehicle!.x).toBeGreaterThan(rightVehicle!.x + rightVehicle!.width - 2);
  await expect(tabs(page)).toHaveCount(10);
  const labels = await collectRowLabels(page);
  expect(labels.length).toBeGreaterThan(40);
  for (const label of ['Giá niêm yết', 'Kiểu thân xe', 'Số chỗ', 'Dài × rộng × cao', 'Dung lượng pin', 'Cảnh báo điểm mù']) {
    expect(labels.some((l) => l.includes(label))).toBe(true);
  }
});

test('3 vehicles → three columns', async ({ page }) => {
  await page.goto('/compare?ids=vf8_eco,vf6_plus,vf3_plus');
  await expect(page.locator('.cmp__card')).toHaveCount(3, { timeout: 30_000 });
  await expect(page.locator('.cmp__table thead th').first()).toBeVisible();
});

test('picker search + body-type filters work', async ({ page }) => {
  await page.goto('/compare');
  await page.getByRole('button', { name: 'Chọn xe', exact: true }).click();
  const picker = page.getByRole('dialog');
  await expect(picker.locator('.vpc__card').first()).toBeVisible({ timeout: 15_000 });
  await picker.locator('#vpc-search').fill('VF 3');
  const items = picker.locator('.vpc__card');
  expect(await items.count()).toBeGreaterThan(0);
  expect(await items.evaluateAll((els) => els.every((el) => (el.textContent ?? '').includes('VF 3')))).toBe(true);
  await picker.locator('#vpc-search').fill('');
  // Page-drawn dropdown (the native <select> popup painted late under the page zoom).
  await picker.getByRole('button', { name: /^Kiểu thân xe/ }).click();
  await picker.getByRole('option', { name: 'SUV', exact: true }).click();
  expect(await items.count()).toBeGreaterThan(0);
  expect(await items.evaluateAll((els) => els.every((el) => (el.textContent ?? '').includes('SUV')))).toBe(true);
});

test('both-missing rows render the missing label on both sides', async ({ page }) => {
  await page.goto(`/compare?ids=${IDS2}`);
  // A field neither VF 8 Eco nor VF 6 Plus publishes (shown as "Không công bố" for on-sale models).
  const row = await showRow(page, 'Hệ thống quản lý nhiệt tích hợp');
  await expect(row).toBeVisible({ timeout: 30_000 });
  expect(await row.locator('td', { hasText: 'Không công bố' }).count()).toBe(2);
});

test('explicit false renders Không; verified split gets a star', async ({ page }) => {
  await page.goto(`/compare?ids=${IDS2}`);
  const row = await showRow(page, 'Cảnh báo phương tiện cắt ngang phía sau');
  await expect(row).toBeVisible({ timeout: 30_000 });
  await expect(row).toContainText('Không');
  await expect(row.locator('.cmp__star')).toHaveCount(1);
});

test('unknown opposite side never gets a unique marker', async ({ page }) => {
  await page.goto(`/compare?ids=${IDS2}`);
  await tabs(page).first().waitFor({ timeout: 30_000 });
  let seen = 0;
  for (let i = 0; i < (await tabs(page).count()); i++) {
    await tabs(page).nth(i).click();
    const rows = page.locator('.cmp__table tbody tr', { hasText: 'Không công bố' });
    seen += await rows.count();
    expect(await rows.evaluateAll((els) => els.every((el) => !el.querySelector('.cmp__star')))).toBe(true);
  }
  expect(seen).toBeGreaterThan(0);
});

test('tabs swap the table in place, without scrolling the page', async ({ page }) => {
  await page.goto(`/compare?ids=${IDS2}`);
  const overview = page.getByRole('tab', { name: 'Tổng quan' });
  const exterior = page.getByRole('tab', { name: 'Ngoại thất' });
  await expect(exterior).toBeVisible({ timeout: 30_000 });
  await expect(overview).toHaveAttribute('aria-selected', 'true');
  await expect(exterior).toHaveAttribute('aria-selected', 'false');
  const before = await page.evaluate(() => window.scrollY);
  await exterior.click();
  await expect(exterior).toHaveAttribute('aria-selected', 'true');
  await expect(overview).toHaveAttribute('aria-selected', 'false');
  // Exactly one panel, the selected one, right under the bar; the page did not jump.
  await expect(page.getByRole('tabpanel')).toHaveCount(1);
  await expect(page.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', await exterior.getAttribute('id'));
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  // Arrow keys move between tabs.
  await exterior.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Nội thất' })).toHaveAttribute('aria-selected', 'true');
});

test('category tab shows that group right below', async ({ page }) => {
  await page.goto(`/compare?ids=${IDS2}`);
  await page.getByRole('tab', { name: 'Nội thất' }).click();
  const panel = page.getByRole('tabpanel');
  await expect(panel).toContainText('Màn hình', { timeout: 15_000 });
});

test('refresh preserves selection via URL', async ({ page }) => {
  await page.goto(`/compare?ids=${IDS2}`);
  await expect(page.locator('.cmp__card')).toHaveCount(2, { timeout: 30_000 });
  await page.reload();
  await expect(page).toHaveURL(/ids=vf8_eco,vf6_plus/);
  await expect(page.locator('.cmp__card')).toHaveCount(2, { timeout: 30_000 });
});

test('no stepper anywhere on Compare', async ({ page }) => {
  await page.goto(`/compare?ids=${IDS2}`);
  await expect(page.locator('.cmp__card').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.wizard')).toHaveCount(0);
  await expect(page.getByText('Chốt lựa chọn')).toHaveCount(0);
  await expect(page.getByText('Chọn xe để so sánh')).toHaveCount(0);
  await expect(page.getByText('Khôi phục lựa chọn trước')).toHaveCount(0);
});

test('card grid stages selection; CTA exactly “So sánh” applies it', async ({ page }) => {
  await page.goto('/compare');
  await page.getByRole('button', { name: 'Chọn xe', exact: true }).click();
  const picker = page.getByRole('dialog');
  await expect(picker.locator('.vpc__card').first()).toBeVisible({ timeout: 15_000 });
  const cta = page.getByRole('button', { name: /^So sánh(?: \(\d+\))?$/ });
  await expect(cta).toBeVisible();
  await expect(cta).toBeDisabled();
  await expect(picker.locator('.vpc__card .vpc__image .vpc__photo').first()).toBeVisible();
  await picker.locator('.vpc__card').nth(0).click();
  await picker.locator('.vpc__card').nth(1).click();
  await expect(picker.locator('.vpc__card.is-selected')).toHaveCount(2);
  await expect(picker.locator('.vpc__card.is-selected .vpc__mark', { hasText: '✓' })).toHaveCount(2);
  await expect(cta).toBeEnabled();
  await cta.click();
  await expect(page).toHaveURL(/ids=[^&]+/);
  await expect(page.locator('.cmp__card')).toHaveCount(2, { timeout: 30_000 });
});
test('card grid shows 3 per row on desktop', async ({ page }) => {
  await page.goto('/compare');
  await page.getByRole('button', { name: 'Chọn xe', exact: true }).click();
  const picker = page.getByRole('dialog');
  await expect(picker.locator('.vpc__card').first()).toBeVisible({ timeout: 15_000 });
  const cols = await picker.locator('.vpc__grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  expect(cols).toBe(3);
});

test('cards offer detail + test drive only; × removes a vehicle', async ({ page }) => {
  await page.goto(`/compare?ids=${IDS2}`);
  await expect(page.locator('.cmp__card')).toHaveCount(2, { timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Đổi xe' })).toHaveCount(0);
  await page.locator('.cmp__card-remove').first().click();
  // One vehicle left: back to the selection stage with that vehicle in the first slot.
  await expect(page.locator('.cmp-stage__car')).toHaveCount(1);
});

test('compare header → public TCO', async ({ page }) => {
  await page.goto(`/compare?ids=${IDS2}`);
  await expect(page.locator('.cmp__card')).toHaveCount(2, { timeout: 30_000 });
  await page.getByRole('link', { name: 'Ước tính chi phí' }).first().click();
  await expect(page).toHaveURL(/\/tco(?:\?|$)/);
});
