/**
 * TCO + Test-Drive E2E (Part 27, items 15–29).
 * Single-page calculator, single-page form, validation, single submit.
 */
import { test, expect, type Page } from '@playwright/test';

test.setTimeout(120_000);

async function customer(page: Page) {
  const username = `tdf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const password = 'disposable-flow-test';
  const registered = await page.request.post('/api/v1/auth/register/customer', { data: { username, password } });
  expect(registered.ok()).toBeTruthy();
  const login = await page.request.post('/api/v1/auth/token', { form: { username, password } });
  expect(login.ok()).toBeTruthy();
  const token = (await login.json()).access_token;
  await page.addInitScript((t) => localStorage.setItem('p088_token', t), token);
}

function futureISO(days: number): string {
  return new Date(Date.now() + days * 86400_000).toISOString().slice(0, 10);
}

test('TCO has no stepper and clamps invalid numerics', async ({ page }) => {
  await page.goto('/tco?variant=vf8_eco');
  await expect(page.locator('.wizard')).toHaveCount(0);
  await expect(page.getByText('Chốt lựa chọn')).toHaveCount(0);
  await page.getByRole('button', { name: 'Sử dụng dài hạn' }).click();
  // The calculator recomputes live; out-of-range input is clamped, never used negative.
  const monthlyKm = page.getByLabel(/Quãng đường mỗi tháng/);
  await monthlyKm.fill('-5');
  await expect(monthlyKm).toHaveValue('1');
  const consumption = page.getByLabel(/Mức tiêu thụ điện/);
  await consumption.fill('-3');
  await expect(consumption).toHaveValue('1');
  // Ownership period is a fixed choice, not free text.
  await expect(page.getByRole('button', { name: '99 năm' })).toHaveCount(0);
  await page.getByRole('button', { name: '10 năm' }).click();
  await expect(page.getByText('Tổng chi phí sở hữu sau 10 năm')).toBeVisible();
});

test('TCO transfers vehicle, shows verified price and assumptions, invents no fees', async ({ page }) => {
  await page.goto('/tco?variants=vf8_eco,vf6_plus');
  await expect(page.locator('.tco-page__current')).toContainText('VF 8 Eco', { timeout: 15_000 });
  await expect(page.getByText('Chi phí ban đầu')).toBeVisible();
  await expect(page.locator('.tco-page__initial')).toContainText('Giá xe');
  await page.getByRole('button', { name: 'Sử dụng dài hạn' }).click();
  await expect(page.locator('.tco-cost').getByText('trước bạ')).toHaveCount(0);
  await page.getByLabel(/Mức tiêu thụ điện/).fill('16');
  await page.getByLabel(/Quãng đường mỗi tháng/).fill('1200');
  await page.getByLabel(/Đơn giá điện sạc/).fill('3000');
  await page.getByRole('button', { name: '5 năm' }).click();
  // 1200 km × 16 kWh/100km × 3000 ₫ = 576.000 ₫ charging per month.
  await expect(page.getByText(/576\.000 ₫ \/ tháng/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Tổng chi phí sở hữu sau 5 năm')).toBeVisible();
  // The long formula caveat was removed on request (2026-10-12); inputs stay editable.
  await expect(page.getByText(/Ước tính theo công thức TCO chuẩn hóa/)).toHaveCount(0);
  await expect(page.getByText(/Catalog chuẩn:/)).toHaveCount(0);
});

test('Test Drive has no wizard; all sections on one page', async ({ page }) => {
  await customer(page);
  await page.goto('/test-drive?variant=vf8_eco');
  await expect(page.locator('.tdrive__progress')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tiếp tục', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Quay lại', exact: true })).toHaveCount(0);
  for (const h of ['Thông tin khách hàng', 'Lựa chọn xe', 'Thời gian', 'Showroom lái thử', 'Yêu cầu khác', 'Xác nhận']) {
    await expect(page.getByRole('heading', { name: h })).toBeVisible({ timeout: 15_000 });
  }
  await expect(page.locator('.tdrive__form button[type=submit]')).toBeVisible();
});

test('Test Drive blocks invalid phone, email and past date', async ({ page }) => {
  await customer(page);
  let posts = 0;
  page.on('request', (req) => { if (req.method() === 'POST' && req.url().endsWith('/test-drive-requests')) posts += 1; });
  await page.goto('/test-drive?variant=vf8_eco');
  await expect(page.locator('.tdrive__form button[type=submit]')).toBeVisible({ timeout: 15_000 });
  await page.getByLabel('Họ tên').fill('Người Thử Nghiệm');
  await page.getByLabel('Số điện thoại').fill('123');
  await page.getByLabel(/Email/).fill('not-an-email');
  const yesterday = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);
  await page.getByLabel('Ngày mong muốn').fill(yesterday);
  await page.getByLabel('Khung giờ mong muốn').selectOption('10:00-12:00');
  await page.getByLabel('Tỉnh / Thành phố').selectOption('hn');
  await page.getByRole('radio', { name: /VinFast Phạm Văn Đồng/ }).check();
  await page.getByRole('checkbox', { name: /đồng ý để VinFast liên hệ/ }).check();
  await page.locator('.tdrive__form button[type=submit]').click();
  await expect(page.getByText('Số điện thoại di động Việt Nam chưa đúng')).toBeVisible();
  await expect(page.getByText('Email chưa đúng định dạng.')).toBeVisible();
  await expect(page.getByText(/Ngày mong muốn từ hôm nay/)).toBeVisible();
  expect(posts).toBe(0);
});

test('Test Drive enforces variant-vehicle match, color availability and consent', async ({ page }) => {
  await customer(page);
  let posts = 0;
  page.on('request', (req) => { if (req.method() === 'POST' && req.url().endsWith('/test-drive-requests')) posts += 1; });
  await page.goto('/test-drive?variant=vf8_eco');
  await expect(page.locator('#td-variant')).toHaveValue('vf8_eco', { timeout: 15_000 });
  // Switching model resets the variant to one that belongs to it.
  await page.locator('#td-vehicle').selectOption('vf3');
  expect(await page.locator('#td-variant').inputValue()).not.toBe('vf8_eco');
  // Foreign color is rejected.
  await page.goto('/test-drive?variant=vf3_plus&color=vf9_jet_black');
  await expect(page.locator('#td-variant')).toHaveValue('vf3_plus', { timeout: 15_000 });
  await page.getByLabel('Họ tên').fill('Người Thử Nghiệm');
  await page.getByLabel('Số điện thoại').fill('0900000111');
  await page.getByLabel('Ngày mong muốn').fill(futureISO(30));
  await page.getByLabel('Khung giờ mong muốn').selectOption('10:00-12:00');
  await page.getByLabel('Tỉnh / Thành phố').selectOption('hn');
  await page.getByRole('radio', { name: /VinFast Phạm Văn Đồng/ }).check();
  await page.locator('.tdrive__form button[type=submit]').click();
  await expect(page.getByText('Màu đã chọn không thuộc phiên bản này.')).toBeVisible();
  await expect(page.getByText('Vui lòng đồng ý xử lý dữ liệu cá nhân')).toBeVisible();
  expect(posts).toBe(0);
});

test('Test Drive preserves prefill and submits exactly once', async ({ page }) => {
  await customer(page);
  let posts = 0;
  page.on('request', (req) => { if (req.method() === 'POST' && req.url().endsWith('/test-drive-requests')) posts += 1; });
  await page.goto('/test-drive?variant=vf3_plus&color=vf3_solar_ruby');
  await expect(page.locator('#td-variant')).toHaveValue('vf3_plus', { timeout: 15_000 });
  await expect(page.locator('#td-color')).toHaveValue('vf3_solar_ruby');
  await page.getByLabel('Họ tên').fill('Người Thử Nghiệm');
  await page.getByLabel('Số điện thoại').fill('090 000 0111');
  await page.getByLabel(/Email/).fill('Nguoi@Example.com');
  await page.getByLabel('Ngày mong muốn').fill(futureISO(30));
  await page.getByLabel('Khung giờ mong muốn').selectOption('10:00-12:00');
  await page.getByLabel('Tỉnh / Thành phố').selectOption('hn');
  await page.getByRole('radio', { name: /VinFast Phạm Văn Đồng/ }).check();
  await page.getByRole('checkbox', { name: /đồng ý để VinFast liên hệ/ }).check();
  const response = page.waitForResponse((res) => res.url().endsWith('/test-drive-requests') && res.request().method() === 'POST');
  await page.locator('.tdrive__form button[type=submit]').evaluate((b) => { (b as HTMLButtonElement).click(); (b as HTMLButtonElement).click(); });
  const booking = await (await response).json();
  await expect(page.getByText(/Mã đặt lịch/)).toBeVisible();
  expect(posts).toBe(1);
  expect(booking.variant_id).toBe('vf3_plus');
  expect(booking.preferences.preferred_location).toContain('VinFast Phạm Văn Đồng');
  expect(booking.showroom_id).toBe('sr-hn-phamvandong');
});
