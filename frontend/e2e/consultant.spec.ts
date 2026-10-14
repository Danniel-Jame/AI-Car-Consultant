/**
 * CONSULTANT browser E2E — API builds the customer context (consultation,
 * lead, test drive); the BROWSER proves dashboard → lead detail → HITL →
 * analytics against the real backend.
 */
import { test, expect, request as baseRequest } from '@playwright/test';
import { staffLoginViaUi } from './helpers/auth';
import { claimFromBell } from './helpers/staff';

const BACKEND = 'http://127.0.0.1:8000';
const CONSULTANT = {
  username: process.env.PLAYWRIGHT_CONSULTANT_USERNAME ?? 'pw_consultant',
  password: process.env.PLAYWRIGHT_CONSULTANT_PASSWORD ?? 'pw-consultant-local-dev-only',
};
const STAMP = Date.now().toString(36);
const CUSTOMER = { username: `pw_ctx_${STAMP}`, password: `pw-${STAMP}secret` };
const LEAD_NAME = `PW CTX ${STAMP}`;

test.setTimeout(600_000);

test('consultant: dashboard → lead → HITL approve → analytics', async ({ page }) => {
  // --- Setup via backend API: consultation + lead + test drive ---
  const api = await baseRequest.newContext({ baseURL: BACKEND });
  await api.post('/api/v1/auth/register/customer', { data: CUSTOMER });
  const login = await api.post('/api/v1/auth/token', {
    form: { username: CUSTOMER.username, password: CUSTOMER.password },
  });
  expect(login.ok()).toBeTruthy();
  const token = (await login.json()).access_token as string;
  const auth = { Authorization: `Bearer ${token}` };
  const turns = [
    'Ngân sách tối đa 900 triệu',
    'Gia đình 4 người, cần 5 chỗ',
    'Chủ yếu đi trong thành phố',
    'Mỗi ngày đi 40 km',
    'Chỉ sạc trạm công cộng',
    'Tư vấn xe phù hợp',
  ];
  let sid: string | undefined;
  for (const turn of turns) {
    const chat = await api.post('/api/v1/chat', {
      headers: { ...auth, 'Content-Type': 'application/json' },
      data: sid ? { message: turn, session_id: sid } : { message: turn },
      timeout: 180_000,
    });
    expect(chat.ok()).toBeTruthy();
    const body = (await chat.json()) as { session_id?: string };
    if (body.session_id) sid = body.session_id;
  }
  expect(sid).toBeTruthy();
  const final = await (
    await api.post('/api/v1/chat', {
      headers: { ...auth, 'Content-Type': 'application/json' },
      data: { message: 'Tư vấn xe phù hợp', session_id: sid },
      timeout: 180_000,
    })
  ).json();
  expect(final.recommendations?.length ?? 0).toBeGreaterThan(0);
  const leadRes = await api.post('/api/v1/leads', {
    headers: { ...auth, 'Content-Type': 'application/json' },
    data: {
      name: LEAD_NAME,
      phone: '0900000222',
      session_id: sid,
      interested_vehicle_ids: ['vf8'],
      showroom_id: 'sr-e2e',
    },
  });
  expect(leadRes.status()).toBe(201);
  const lead = (await leadRes.json()) as { lead_id: string };
  const future = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);
  const driveRes = await api.post('/api/v1/test-drive-requests', {
    headers: { ...auth, 'Content-Type': 'application/json' },
    data: {
      name: LEAD_NAME,
      phone: '0900000222',
      session_id: sid,
      variant_id: 'vf8_eco',
      requested_date: future,
      lead_id: lead.lead_id,
    },
  });
  expect(driveRes.status()).toBe(201);
  await api.dispose();

  // --- Browser: staff portal login (consultant role) ---
  await staffLoginViaUi(page, CONSULTANT);
  await claimFromBell(page, LEAD_NAME);

  // --- Dashboard: KPIs + assigned lead ---
  await expect(page.getByRole('heading', { name: 'Tổng quan' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('main').getByText('Lịch lái thử cần xác nhận')).toBeVisible();
  await expect(page.getByText(LEAD_NAME).first()).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: 'test-results/consultant-dashboard.png' });

  // --- Leads list ---
  await page.goto('/staff/leads');
  await expect(page.getByRole('heading', { name: 'Lead của tôi' })).toBeVisible();
  await page.getByLabel('Tìm kiếm').fill(LEAD_NAME);
  await expect(page.getByText('0900000222')).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: 'test-results/consultant-leads.png' });

  // --- Lead detail: context + HITL approve ---
  await page.getByRole('link', { name: 'Chi tiết' }).first().click();
  await expect(page).toHaveURL(new RegExp(`/staff/leads/${lead.lead_id}`));
  await expect(page.getByRole('heading', { name: 'Nhu cầu khách hàng' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('900 triệu', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Đề xuất của AI' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Khu vực mong muốn' })).toBeVisible();
  await expect(page.getByText('Cách phân bổ')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/consultant-lead.png' });

  // HITL review with fixed choices: keep the AI shortlist + a preset note.
  await page.getByRole('button', { name: 'Giữ đề xuất' }).click();
  await page.getByLabel(/Ghi chú tư vấn/).selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Lưu quyết định' }).click();
  await expect(page.getByText('Đã duyệt').first()).toBeVisible({ timeout: 20_000 });

  // --- Reload: review persists (PostgreSQL truth) ---
  await page.reload();
  await expect(page.getByText('Đã duyệt').first()).toBeVisible({ timeout: 20_000 });

  // --- Test-drive context visible ---
  await expect(page.getByRole('heading', { name: 'Lịch lái thử' })).toBeVisible();
  await expect(page.getByText('Chờ xác nhận').first()).toBeVisible();

  // --- Consultation lifecycle (decision 2026-10-14): claimed → consulted (classified) → completed ---
  await expect(page.locator('.st-hero .status-pill')).toHaveText('Đã nhận');
  await page.getByRole('button', { name: 'Lưu kết quả tư vấn' }).click();
  await expect(page.getByText('Chọn mức độ tiềm năng của khách.')).toBeVisible();
  await page.getByText('Tiềm năng cao', { exact: true }).click();
  await page.getByLabel(/Ghi chú cuộc gọi/).fill('Khách muốn lái thử cuối tuần.');
  await page.getByRole('button', { name: 'Lưu kết quả tư vấn' }).click();
  await expect(page.locator('.st-hero .status-pill')).toHaveText('Đã tư vấn', { timeout: 20_000 });
  // Closing is the last step (2026-10-14): blocked while the drive is open, and
  // "test drive arranged" comes from the drive list, not a question.
  const close = page.getByRole('button', { name: 'Hoàn tất & đóng lead' });
  await expect(close).toBeDisabled();
  await expect(page.getByText(/Còn 1 lịch lái thử chưa xong/)).toBeVisible();
  await page.getByRole('button', { name: 'Xác nhận lịch' }).click();
  await page.getByRole('button', { name: 'Hoàn thành', exact: true }).click();
  await expect(close).toBeEnabled({ timeout: 20_000 });
  page.once('dialog', (dialog) => void dialog.accept());
  await close.click();
  await expect(page.locator('.st-hero .status-pill')).toHaveText('Hoàn tất', { timeout: 20_000 });
  await expect(page.getByText('Chốt bán thành công')).toHaveCount(0);
  // Closed: read-only, with the drive outcome taken from the list.
  await expect(page.getByText('Lead đã đóng: chỉ xem, không chỉnh sửa hay thao tác thêm.')).toBeVisible();
  await expect(page.getByText('Có lái thử').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hủy', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sửa phân loại' })).toHaveCount(0);

  // --- Analytics renders backend metrics ---
  await page.goto('/staff/analytics');
  await expect(page.getByRole('heading', { name: /Phân tích/ })).toBeVisible();
  await expect(page.getByText('Hội thoại → Lead')).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: 'test-results/consultant-analytics.png' });
});
