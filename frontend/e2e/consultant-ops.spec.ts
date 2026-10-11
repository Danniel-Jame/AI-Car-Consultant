/**
 * Consultant operations E2E (Part 25 items 41–44).
 * Pending test-drive queue, VI labels, analytics from real data.
 */
import { test, expect, request as baseRequest } from '@playwright/test';

const BACKEND = 'http://127.0.0.1:8000';
const CONSULTANT = {
  username: process.env.PLAYWRIGHT_CONSULTANT_USERNAME ?? 'pw_consultant',
  password: process.env.PLAYWRIGHT_CONSULTANT_PASSWORD ?? 'pw-consultant-local-dev-only',
};
const STAMP = Date.now().toString(36);

test.setTimeout(300_000);

test('queue confirms drives; analytics renders real data in Vietnamese', async ({ page }) => {
  // --- Setup: customer lead + requested test drive via API ---
  const api = await baseRequest.newContext({ baseURL: BACKEND });
  const customer = { username: `pw_ops_${STAMP}`, password: `pw-${STAMP}secret` };
  await api.post('/api/v1/auth/register/customer', { data: customer });
  const login = await api.post('/api/v1/auth/token', { form: customer });
  expect(login.ok()).toBeTruthy();
  const token = (await login.json()).access_token as string;
  const auth = { Authorization: `Bearer ${token}` };
  const sid = `ops-${STAMP}`;
  await api.put(`/api/v1/sessions/${sid}`, { headers: { ...auth, 'Content-Type': 'application/json' }, data: { selected_variant_ids: ['vf8_eco'] } });
  const leadRes = await api.post('/api/v1/leads', {
    headers: { ...auth, 'Content-Type': 'application/json' },
    data: { name: `OPS ${STAMP}`, phone: '0900000333', session_id: sid, interested_vehicle_ids: ['vf8'] },
  });
  expect(leadRes.status()).toBe(201);
  const future = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);
  const driveRes = await api.post('/api/v1/test-drive-requests', {
    headers: { ...auth, 'Content-Type': 'application/json' },
    data: { name: `OPS ${STAMP}`, phone: '0900000333', session_id: sid, variant_id: 'vf8_eco', requested_date: future },
  });
  expect(driveRes.status()).toBe(201);
  await api.dispose();

  // --- Consultant login ---
  await page.goto('/consultant/login');
  await page.getByLabel('Tên đăng nhập').fill(CONSULTANT.username);
  await page.getByLabel('Mật khẩu').fill(CONSULTANT.password);
  await page.getByRole('main').getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/consultant$/, { timeout: 15_000 });

  // --- Pending queue with Vietnamese status + confirm action ---
  await expect(page.getByRole('heading', { name: 'Lịch lái thử cần xác nhận' })).toBeVisible({ timeout: 20_000 });
  // Scope to the queue section: once it empties, its table is removed and the
  // next table on the page (latest leads) also lists this customer.
  const queue = page.locator('section', { has: page.getByRole('heading', { name: /Lịch lái thử cần xác nhận/ }) });
  const row = queue.locator('tbody tr', { hasText: `OPS ${STAMP}` });
  await expect(row).toBeVisible({ timeout: 20_000 });
  await expect(row).toContainText('Chờ xác nhận');
  await row.getByRole('button', { name: 'Xác nhận' }).click();
  await expect(row).toHaveCount(0, { timeout: 20_000 });

  // --- Vietnamese lead statuses, no raw English ---
  await page.goto('/consultant/leads');
  await expect(page.locator('select option', { hasText: 'Mới' }).first()).toBeAttached({ timeout: 15_000 });
  expect(await page.locator('select option', { hasText: /^new$/ }).count()).toBe(0);

  // --- Analytics: real funnel, statuses, top vehicles ---
  await page.goto('/consultant/analytics');
  await expect(page.getByText('Khách hàng tiềm năng theo trạng thái')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Lịch lái thử theo trạng thái')).toBeVisible();
  await expect(page.getByText('Dòng xe được quan tâm nhất')).toBeVisible();
  await expect(page.getByText('Đã xếp lịch')).toBeVisible();
});
