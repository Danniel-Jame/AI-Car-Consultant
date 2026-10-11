/**
 * Contact page + context-aware chat (Part 25 items 35–40).
 * Dedicated /contact route (no modal); assistant identity + page context.
 */
import { test, expect, type Page } from '@playwright/test';

test.setTimeout(180_000);

async function customer(page: Page) {
  const username = `ctc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const password = 'disposable-contact-test';
  const registered = await page.request.post('/api/v1/auth/register/customer', { data: { username, password } });
  expect(registered.ok()).toBeTruthy();
  const login = await page.request.post('/api/v1/auth/token', { form: { username, password } });
  expect(login.ok()).toBeTruthy();
  const token = (await login.json()).access_token;
  await page.addInitScript((t) => localStorage.setItem('p088_token', t), token);
}

test('contact page exists, validates, and submits one lead', async ({ page }) => {
  await customer(page);
  await page.goto('/contact?vehicle=vf8');
  await expect(page.getByRole('heading', { name: 'Nhờ tư vấn viên hỗ trợ' })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#contact-vehicle')).toHaveValue('vf8', { timeout: 15_000 });
  // Invalid contact blocked, no request.
  let posts = 0;
  page.on('request', (req) => { if (req.method() === 'POST' && req.url().endsWith('/api/v1/leads')) posts += 1; });
  await page.getByLabel('Họ tên').fill('X');
  await page.getByLabel('Số điện thoại').fill('123');
  await page.getByRole('button', { name: 'GỬI YÊU CẦU TƯ VẤN' }).click();
  await expect(page.getByText('Họ tên từ 2 đến 80 ký tự.')).toBeVisible();
  await expect(page.getByText('Số điện thoại di động Việt Nam chưa đúng')).toBeVisible();
  expect(posts).toBe(0);
  // Valid submit → confirmation, exactly once.
  await page.getByLabel('Họ tên').fill('Người Cần Tư Vấn');
  await page.getByLabel('Số điện thoại').fill('0900000111');
  await page.getByRole('checkbox', { name: /đồng ý để VinFast liên hệ tư vấn/ }).check();
  const response = page.waitForResponse((res) => res.url().endsWith('/api/v1/leads') && res.request().method() === 'POST');
  await page.getByRole('button', { name: 'GỬI YÊU CẦU TƯ VẤN' }).evaluate((b) => { (b as HTMLButtonElement).click(); (b as HTMLButtonElement).click(); });
  const lead = await (await response).json();
  await expect(page.getByRole('heading', { name: /Yêu cầu đã được ghi nhận/ })).toBeVisible();
  expect(posts).toBe(1);
  expect(lead.interested_vehicle_ids).toContain('vf8');
  await page.getByRole('link', { name: 'Xem yêu cầu của tôi' }).click();
  await expect(page).toHaveURL(/\/my-leads/);
});

test('assistant identity is consumer-facing', async ({ page }) => {
  await page.goto('/vehicles/vf3?variant=vf3_plus');
  await expect(page.getByRole('heading', { name: 'VF 3' }).first()).toBeVisible({ timeout: 30_000 });
  await page.locator('.fchat-fab').click();
  const dialog = page.getByRole('dialog', { name: /Trợ lý tư vấn (VinFast|P088)/ });
  await expect(dialog).toBeVisible({ timeout: 10_000 });
  await expect(dialog.getByText(/Trợ lý (P088|V Showroom)/)).toBeVisible();
  await expect(dialog.getByText('Tư vấn xe VinFast')).toBeVisible();
  await expect(dialog.getByText('AICopilot')).toHaveCount(0);
  await expect(dialog.getByText('AI chatbot')).toHaveCount(0);
});

test('page-aware context answers “xe này” from the detail page', async ({ page }) => {
  const res = await page.request.post('/api/v1/chat', {
    data: {
      message: 'Xe này có camera 360 không?',
      guest_client_id: `ctx-${Date.now()}`,
      ui_context: { page: 'vehicle_detail', vehicle_id: 'vf3', variant_id: 'vf3_plus', variantIds: [], search: '' },
    },
  });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  expect(body.response).toContain('VF 3 Plus');
  expect(body.response).toContain('Không (đã xác minh');
});
