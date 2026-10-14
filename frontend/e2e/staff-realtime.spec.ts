/**
 * Unified staff portal + realtime lead pool (decision 0002).
 *
 * Two consultants of the E2E showroom are signed in side by side. A customer
 * books at that showroom; both bells show the lead without a reload, the
 * first "Nhận lead" wins and the other notice flips to "Đã được … tiếp nhận".
 * Consultants see admin tools locked with a no-permission notice; admins
 * open everything from the same menu.
 *
 * Needs: backend on :8000 at migration head and `python -m scripts.seed_playwright_users`.
 * Run against a disposable database, not the shared demo DB: the seeded
 * HCM showroom `sr-e2e` adds its consultants to the HCM city pool.
 */
import { test, expect, request as baseRequest, type Page } from '@playwright/test';
import { staffLoginViaUi } from './helpers/auth';
import { bellItem, openBell } from './helpers/staff';

const BACKEND = 'http://127.0.0.1:8000';
const FIRST = {
  username: process.env.PLAYWRIGHT_CONSULTANT_USERNAME ?? 'pw_consultant',
  password: process.env.PLAYWRIGHT_CONSULTANT_PASSWORD ?? 'pw-consultant-local-dev-only',
};
const SECOND = {
  username: process.env.PLAYWRIGHT_CONSULTANT2_USERNAME ?? 'pw_consultant_2',
  password: process.env.PLAYWRIGHT_CONSULTANT2_PASSWORD ?? 'pw-consultant2-local-dev-only',
};
const ADMIN = {
  username: process.env.PLAYWRIGHT_ADMIN_USERNAME ?? 'pw_admin',
  password: process.env.PLAYWRIGHT_ADMIN_PASSWORD ?? 'pw-admin-local-dev-only',
};
const STAMP = Date.now().toString(36);
const CUSTOMER_NAME = `Realtime ${STAMP}`;

test.setTimeout(180_000);

async function bookAtE2eShowroom(): Promise<void> {
  const api = await baseRequest.newContext({ baseURL: BACKEND });
  const customer = { username: `pw_rt_${STAMP}`, password: `pw-${STAMP}secret` };
  await api.post('/api/v1/auth/register/customer', { data: customer });
  const login = await api.post('/api/v1/auth/token', { form: customer });
  expect(login.ok()).toBeTruthy();
  const auth = { Authorization: `Bearer ${(await login.json()).access_token}`, 'Content-Type': 'application/json' };
  const sid = `rt-${STAMP}`;
  await api.put(`/api/v1/sessions/${sid}`, { headers: auth, data: { selected_variant_ids: ['vf8_eco'] } });
  const lead = await api.post('/api/v1/leads', {
    headers: auth,
    data: { name: CUSTOMER_NAME, phone: '0900000444', session_id: sid, interested_vehicle_ids: ['vf8'], showroom_id: 'sr-e2e' },
  });
  expect(lead.status()).toBe(201);
  await api.dispose();
}

async function waitForLive(page: Page): Promise<void> {
  await openBell(page);
  await expect(page.locator('.ntf__panel[data-live="true"]')).toBeVisible({ timeout: 20_000 });
}

test('first consultant to claim wins; teammate sees it taken live', async ({ browser }) => {
  const first = await (await browser.newContext()).newPage();
  const second = await (await browser.newContext()).newPage();
  await staffLoginViaUi(first, FIRST);
  await staffLoginViaUi(second, SECOND);
  await waitForLive(first);
  await waitForLive(second);

  await bookAtE2eShowroom();

  // Pushed to both open bells — no reload.
  const firstItem = bellItem(first, CUSTOMER_NAME);
  const secondItem = bellItem(second, CUSTOMER_NAME);
  await expect(firstItem.getByRole('button', { name: 'Nhận lead' })).toBeVisible({ timeout: 15_000 });
  await expect(secondItem.getByRole('button', { name: 'Nhận lead' })).toBeVisible({ timeout: 15_000 });
  await expect(first.getByRole('button', { name: /Thông báo, \d+ chưa đọc/ })).toBeVisible();

  await firstItem.getByRole('button', { name: 'Nhận lead' }).click();
  await expect(firstItem.getByRole('link', { name: 'Mở lead →' })).toBeVisible({ timeout: 15_000 });
  // The teammate learns the lead was taken, not by whom.
  await expect(secondItem.getByText('Đã được tiếp nhận')).toBeVisible({ timeout: 15_000 });
  await expect(secondItem.getByRole('button', { name: 'Nhận lead' })).toHaveCount(0);
  await second.screenshot({ path: 'test-results/staff-realtime-taken.png' });

  // The winner owns the lead; the teammate does not.
  await firstItem.getByRole('link', { name: 'Mở lead →' }).click();
  await expect(first).toHaveURL(/\/staff\/leads\/lead-/);
  await second.goto('/staff/leads');
  await expect(second.getByRole('heading', { name: 'Lead của tôi' })).toBeVisible();
  await expect(second.getByText(CUSTOMER_NAME)).toHaveCount(0);

  await first.context().close();
  await second.context().close();
});

test('menu follows the role; admin tools stay admin-only', async ({ browser }) => {
  const consultant = await (await browser.newContext()).newPage();
  await staffLoginViaUi(consultant, FIRST);
  const nav = consultant.getByRole('navigation');
  await expect(nav.getByRole('link', { name: 'Lead' })).toBeVisible();
  await expect(nav.getByRole('link', { name: /Showroom & đội ngũ/ })).toHaveCount(0);
  // A direct URL still gets the no-permission notice.
  await consultant.goto('/staff/team');
  await expect(consultant.getByText('Tài khoản của bạn không có quyền sử dụng chức năng này.')).toBeVisible();
  await consultant.screenshot({ path: 'test-results/staff-no-permission.png' });
  await consultant.context().close();

  const admin = await (await browser.newContext()).newPage();
  await staffLoginViaUi(admin, ADMIN);
  const adminNav = admin.getByRole('navigation');
  await adminNav.getByRole('link', { name: 'Lead' }).click();
  await admin.getByRole('link', { name: 'Kanban' }).click();
  await expect(admin).toHaveURL(/view=kanban/);
  await expect(admin.getByLabel('Pipeline theo trạng thái')).toBeVisible();
  await adminNav.getByRole('link', { name: 'Xu hướng dòng xe' }).click();
  await expect(admin.getByRole('heading', { name: 'Xu hướng dòng xe' })).toBeVisible();
  await adminNav.getByRole('link', { name: /Showroom & đội ngũ/ }).click();
  await expect(admin.getByText('Tài khoản của bạn không có quyền')).toHaveCount(0);
  await openBell(admin);
  await admin.context().close();
});
