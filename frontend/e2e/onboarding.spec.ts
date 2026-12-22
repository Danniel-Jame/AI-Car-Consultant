/**
 * First-run needs-profile setup — no LLM turns. A newly registered customer is
 * sent to /onboarding after sign-in, answers with buttons and keys (skipping one
 * question), and the answers land in the backend profile that chat reads. The
 * profile page re-runs the same flow from question one with answers kept.
 */
import { test, expect, type Page } from '@playwright/test';
import { loginEmailOf, registerViaUi, uniquePhone } from './helpers/auth';

test.setTimeout(120_000);

const activePane = (page: Page) => page.locator('.auth__pane.is-active');

async function signIn(page: Page, user: { username: string; password: string }) {
  if (!/\/login/.test(page.url())) await page.goto('/login');
  const form = activePane(page);
  await form.getByLabel('Email hoặc số điện thoại').fill(loginEmailOf(user));
  await form.getByLabel('Mật khẩu', { exact: true }).fill(user.password);
  await form.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
}

async function backendProfile(page: Page) {
  return page.evaluate(async () => {
    const token = localStorage.getItem('p088_token') ?? '';
    const res = await fetch('/api/v1/profile', { headers: { Authorization: `Bearer ${token}` } });
    return res.json();
  });
}

test('new customer sets up the needs profile step by step', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const user = { username: `pw_onb_${stamp}`, password: `pw-${stamp}secret` };
  await registerViaUi(page, { ...user, fullName: 'Khách Onboarding', phone: uniquePhone() });
  await signIn(page, user);

  await expect(page).toHaveURL(/\/onboarding$/, { timeout: 20_000 });
  await expect(page.getByRole('heading', { name: /Để mình giúp bạn chọn đúng chiếc VinFast/ })).toBeVisible();
  await page.getByRole('button', { name: 'Bắt đầu' }).click();

  // 1. Use (multi-select) — click one, key-select another, then continue.
  await expect(page.getByRole('heading', { name: 'Bạn sẽ dùng xe chủ yếu cho việc gì?' })).toBeVisible();
  await page.getByRole('checkbox', { name: /Đưa đón gia đình/ }).click();
  await page.keyboard.press('1');
  await expect(page.getByRole('checkbox', { name: /Đi làm, đi phố/ })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'Tiếp tục' }).click();

  // 2. Seats — a single choice advances on its own.
  await expect(page.getByRole('heading', { name: 'Thường có bao nhiêu người đi cùng xe?' })).toBeVisible();
  await page.getByRole('radio', { name: /5 người/ }).click();

  // 3. Budget — skipped.
  await expect(page.getByRole('heading', { name: 'Ngân sách tối đa bạn dự tính là bao nhiêu?' })).toBeVisible();
  await page.getByRole('button', { name: 'Bỏ qua câu này' }).click();

  // 4. Daily distance by number key.
  await expect(page.getByRole('heading', { name: 'Mỗi ngày bạn thường đi khoảng bao xa?' })).toBeVisible();
  await page.keyboard.press('2');

  // 5. Priorities, ranked in click order and capped at three.
  await expect(page.getByRole('heading', { name: 'Điều gì quan trọng nhất với bạn?' })).toBeVisible();
  for (const name of [/An toàn cho cả nhà/, /Đi xa mỗi lần sạc/, /Êm ái, rộng rãi/]) {
    await page.getByRole('checkbox', { name }).click();
  }
  await expect(page.getByRole('checkbox', { name: /Cốp rộng/ })).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('6'); // the key path is capped too
  await expect(page.getByRole('checkbox', { name: /Cốp rộng/ })).toHaveAttribute('aria-checked', 'false');
  await page.getByRole('button', { name: 'Hoàn tất' }).click();

  await expect(page.getByRole('heading', { name: 'Hồ sơ của Onboarding đã sẵn sàng' })).toBeVisible();
  await expect(page.getByText('Đã lưu vào hồ sơ')).toBeVisible({ timeout: 15_000 });

  const saved = await backendProfile(page);
  expect(saved.usage_modes).toEqual(['family', 'city']);
  expect(saved.seat_count).toBe(5);
  expect(saved.budget_max_vnd ?? null).toBeNull();
  expect(saved.daily_distance_km).toBe(35);
  expect(saved.priorities).toEqual(['safety', 'range', 'comfort']);

  // The profile page offers the same flow again, from question one, answers kept.
  await page.goto('/profile');
  await page.getByRole('button', { name: 'Chỉnh sửa' }).click();
  await expect(page).toHaveURL(/\/onboarding\?mode=edit$/);
  await expect(page.getByRole('heading', { name: 'Bạn sẽ dùng xe chủ yếu cho việc gì?' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Đưa đón gia đình/ })).toHaveAttribute('aria-checked', 'true');
});

test('a customer who postpones setup is not asked again on this device', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const user = { username: `pw_onbl_${stamp}`, password: `pw-${stamp}secret` };
  await registerViaUi(page, { ...user, phone: uniquePhone() });
  await signIn(page, user);

  await expect(page).toHaveURL(/\/onboarding$/, { timeout: 20_000 });
  await page.getByRole('button', { name: 'Để sau', exact: true }).click();
  // The encouragement step comes before leaving.
  await expect(page.getByText('Chỉ mất khoảng một phút thôi')).toBeVisible();
  await page.getByRole('button', { name: 'Vẫn để sau' }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.evaluate(() => localStorage.removeItem('p088_token'));
  await page.goto('/login');
  await signIn(page, user);
  await expect(page).toHaveURL(/\/$/, { timeout: 20_000 });
});
