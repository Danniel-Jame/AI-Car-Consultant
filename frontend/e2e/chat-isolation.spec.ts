/**
 * Chat isolation E2E — no LLM turns. Verifies the identity contract:
 * per-owner localStorage slots, logout clears UI, B never sees A's transcript,
 * expired auth surfaces friendly state, and idle sessions can restart.
 */
import { test, expect } from '@playwright/test';

test.setTimeout(120_000);

const A = { username: `pw_isoA_${Date.now().toString(36)}`, password: `pw-${Math.random().toString(36).slice(2, 10)}!x` };
const B = { username: `pw_isoB_${Date.now().toString(36)}`, password: `pw-${Math.random().toString(36).slice(2, 10)}!y` };

async function register(page: import('@playwright/test').Page, u: { username: string; password: string }) {
  await page.goto('/register');
  await page.getByLabel('Tên đăng nhập').fill(u.username);
  await page.getByLabel('Mật khẩu').fill(u.password);
  await page.getByRole('button', { name: 'Đăng ký', exact: true }).click();
  await expect(page).toHaveURL(/\/profile/, { timeout: 20_000 });
}

async function logout(page: import('@playwright/test').Page) {
  await page.goto('/');
  const account = page.getByRole('button', { name: /Mở menu tài khoản|Đóng menu tài khoản/ });
  const headerLogin = page.getByRole('banner').getByRole('link', { name: 'Đăng nhập' });
  // Wait for the header to settle on an auth state before deciding to log out.
  await expect(account.or(headerLogin).first()).toBeVisible({ timeout: 15_000 });
  if (await account.isVisible()) {
    await account.click();
    await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
  }
  await expect(headerLogin).toBeVisible({ timeout: 10_000 });
}

async function login(page: import('@playwright/test').Page, u: { username: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Tên đăng nhập').fill(u.username);
  await page.getByLabel('Mật khẩu').fill(u.password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(/\/catalog|\/profile|\/$/, { timeout: 20_000 });
}

async function messagesKey(page: import('@playwright/test').Page): Promise<string> {
  const existing = await page.evaluate(
    () => Object.keys(localStorage).find((k) => k.startsWith('vinfast_messages:')) ?? '',
  );
  if (existing) return existing;
  // Keys are written lazily on first chat/profile write; derive the owner
  // slot directly from the backend identity so the test never guesses.
  const owner = await page.evaluate(async () => {
    const token = localStorage.getItem('p088_token') ?? '';
    const res = await fetch('/api/v1/auth/me', { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return '';
    const me = (await res.json()) as { id?: string };
    return me.id ?? '';
  });
  expect(owner).not.toBe('');
  return `vinfast_messages:${owner}`;
}

const WELCOME = 'Xin chào! Em là P088';

async function openChat(page: import('@playwright/test').Page) {
  await page.locator('.fchat-fab').click();
  await expect(page.getByRole('dialog', { name: /Trợ lý tư vấn (VinFast|P088)/ })).toBeVisible({ timeout: 10_000 });
}

test('chat isolated between two users; logout clears private state', async ({ page }) => {
  await register(page, A);
  await logout(page);
  await register(page, B);
  await logout(page);

  // A logs in, inject a persisted transcript for A's owner slot, reload.
  await login(page, A);
  const keyA = await messagesKey(page);
  expect(keyA).toContain('vinfast_messages:');
  const marker = `MARKER_A_${Date.now().toString(36)}`;
  await page.evaluate(
    ([key, text]) => {
      const msg = [{ id: 'm1', role: 'user', content: text, timestamp: new Date().toISOString() }];
      localStorage.setItem(key, JSON.stringify(msg));
    },
    [keyA, marker] as const,
  );
  await page.reload();
  await openChat(page);
  await expect(page.getByText(marker)).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press('Escape');

  // Logout clears private UI state.
  await logout(page);
  await openChat(page);
  await expect(page.getByText(marker)).toHaveCount(0);
  await expect(page.getByText(WELCOME)).toBeVisible();
  await page.keyboard.press('Escape');

  // B logs in and must never see A's transcript.
  await login(page, B);
  await openChat(page);
  await expect(page.getByText(marker)).toHaveCount(0);
  await expect(page.getByText(WELCOME)).toBeVisible();
});

test('expired chat session can recover via new session', async ({ page }) => {
  await page.goto('/');
  await openChat(page);
  // Simulate a stale backend session id, then reset (mirrors 404 recovery).
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('vinfast_session:')) ?? 'vinfast_session:guest';
    localStorage.setItem(key, JSON.stringify('session-stale-123'));
  });
  await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).click();
  await expect(page.getByText(WELCOME)).toBeVisible();
});
