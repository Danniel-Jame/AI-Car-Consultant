import { test, expect, type Page } from '@playwright/test';

test.setTimeout(90_000);
async function customer(page: Page) {
  const username = `crawl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const password = 'disposable-showroom-test';
  const registered = await page.request.post('/api/v1/auth/register/customer', { data: { username, password } });
  expect(registered.ok()).toBeTruthy();
  const login = await page.request.post('/api/v1/auth/token', { form: { username, password } });
  expect(login.ok()).toBeTruthy();
  const token = (await login.json()).access_token;
  await page.addInitScript(token => localStorage.setItem('p088_token', token), token);
}

test('catalog data, exact vehicle banners and static color switching', async ({ page }) => {
  await page.goto('/vehicles/vf3?variant=vf3_plus');
  const data = await (await page.request.get('/api/v1/catalog/variants/vf3_plus')).json();
  expect(data.price_vnd).toBe(304000000);
  const colors = data.colors.filter((c: { color_type: string; image_url?: string }) => c.color_type === 'exterior' && c.image_url);
  expect(colors.length).toBeGreaterThan(1);
  expect(colors.every((c: { hex?: string }) => !c.hex)).toBeTruthy();
  for (const color of colors.slice(0, 2)) {
    await page.getByRole('button', { name: color.name, exact: true }).click();
    await expect(page.locator('.vdetail__photo')).toHaveAttribute('src', color.image_url);
    await expect(page.getByRole('button', { name: color.name, exact: true })).toHaveAttribute('aria-pressed', 'true');
  }
  await page.goto('/vehicles/vf8?variant=vf8_eco');
  await expect(page.locator('.vdetail__photo')).toHaveAttribute('src', /\/vf8\/vf8_/);
  expect(await page.locator('.vdetail__photo').getAttribute('src')).not.toContain('all_new');
  const filters = await (await page.request.get('/api/v1/catalog/filters')).json();
  expect(filters.body_types).toContain('MiniCar');
});

test('Compare picker → detail → refresh → Test Drive keep selection', async ({ page }) => {
  await page.goto('/compare?ids=vf6_plus');
  await expect(page).toHaveURL(/\/compare\?ids=vf6_plus/);
  await page.getByRole('button', { name: 'Chọn xe', exact: true }).click();
  const picker = page.getByRole('dialog');
  await expect(picker).toBeVisible({ timeout: 15_000 });
  await picker.locator('#vpc-search').fill('VF 7');
  await picker.locator('.vpc__card', { hasText: 'VF 7 Plus' }).first().click();
  await page.getByRole('button', { name: 'So sánh (2)', exact: true }).click();
  await expect(page.locator('.cmp__card')).toHaveCount(2, { timeout: 30_000 });
  await expect(page.locator('.cmp__table').first()).toBeVisible();
  await expect(page.locator('.cmp__table').first()).toContainText('Không công bố');
  await page.locator('.cmp__card').filter({ hasText: 'VF 6 Plus' }).getByRole('link', { name: 'Thông tin chi tiết' }).click();
  await expect(page).toHaveURL(/\/vehicles\/vf6\?variant=vf6_plus/);
  await page.goBack();
  await page.reload();
  await expect(page.locator('.cmp__card')).toHaveCount(2, { timeout: 30_000 });
  await expect(page.locator('a[href="/test-drive?variant=vf6_plus"]')).toBeVisible();
  await expect(page).toHaveURL(/\/compare\?ids=vf6_plus%2Cvf7_plus/);
});

test('single-form booking submits one persisted request', async ({ page }) => {
  await customer(page);
  await page.goto('/vehicles/vf8?variant=vf8_plus');
  await page.locator('a[href^="/test-drive?variant=vf8_plus"]').first().click();
  await expect(page.locator('#td-variant')).toHaveValue('vf8_plus', { timeout: 15_000 });
  await page.getByLabel('Họ tên').fill('Người thử nghiệm');
  await page.getByLabel('Số điện thoại').fill('0900000111');
  await page.getByLabel('Tỉnh / Thành phố').selectOption('hn');
  await page.getByRole('radio', { name: /VinFast Phạm Văn Đồng/ }).check();
  await page.getByLabel('Ngày mong muốn').fill(new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10));
  await page.getByLabel('Khung giờ mong muốn').selectOption('10:00-12:00');
  await page.getByRole('checkbox', { name: /đồng ý để VinFast liên hệ/ }).check();
  let submissions = 0;
  page.on('request', req => { if (req.method() === 'POST' && req.url().endsWith('/test-drive-requests')) submissions++; });
  const response = page.waitForResponse(res => res.url().endsWith('/test-drive-requests') && res.request().method() === 'POST');
  await page.getByRole('button', { name: 'ĐĂNG KÝ LÁI THỬ', exact: true }).evaluate(button => { (button as HTMLButtonElement).click(); (button as HTMLButtonElement).click(); });
  const booking = await (await response).json();
  await expect(page.getByText(/Mã đặt lịch/)).toBeVisible();
  expect(submissions).toBe(1);
  expect(booking.variant_id).toBe('vf8_plus');
  expect(booking.preferences.preferred_location).toContain('VinFast Phạm Văn Đồng');
  expect(booking.showroom_id).toBe('sr-hn-phamvandong');
  expect(booking.preferences.preferred_time).toBe('10:00-12:00');
});

for (const [width, height] of [[1920,1080],[1440,900],[1280,800],[768,1024],[390,844]]) {
  test(`responsive showroom ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const [name, url] of Object.entries({ home: '/', catalog: '/catalog', detail: '/vehicles/vf8?variant=vf8_eco', compare: '/compare?ids=vf8_eco,vf6_plus', drive: '/test-drive?variant=vf8_eco', contact: '/contact?vehicle=vf8', cost: '/tco?variant=vf8_eco' })) {
      await page.goto(url);
      await page.waitForLoadState('networkidle');
      await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise(resolve => setTimeout(resolve, 60)); } window.scrollTo(0, 0); });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), name).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `test-results/crawl-${name}-${width}.png`, fullPage: true });
      expect(await page.locator('img').evaluateAll(images => images.filter(i => i.complete && i.naturalWidth === 0 && i.getAttribute('src')).map(i => i.getAttribute('src'))), name).toEqual([]);
    }
  });
}
