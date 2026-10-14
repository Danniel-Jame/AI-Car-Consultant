/**
 * UI auth helpers for the 2026-10 sign-in flow: registration collects
 * contact data and a confirmed password, then sends the user to /login;
 * a customer sign-in without a protected target lands on "/". A new account
 * with an empty needs profile is first shown /onboarding, which these helpers
 * dismiss ("Để sau") unless a spec drives it itself.
 * The e-mail is the customer's sign-in name (no separate username field);
 * `username` only seeds a unique default e-mail.
 */
import { expect, type Page } from '@playwright/test';

export interface UiCustomer {
  username: string;
  password: string;
  fullName?: string;
  phone?: string;
  email?: string;
  city?: 'hcm' | 'hn';
}

/** A unique Vietnamese mobile number per run (the backend keeps phones unique). */
export function uniquePhone(seed = Date.now()): string {
  return `09${String(seed).slice(-8).padStart(8, '0')}`;
}

/** The e-mail a UI-registered customer signs in with. */
export const loginEmailOf = (user: Pick<UiCustomer, 'username' | 'email'>): string =>
  (user.email ?? `${user.username}@example.com`).toLowerCase();

/** Sign-in and registration share one card; only the visible pane is interactive. */
const activePane = (page: Page) => page.locator('.auth__pane.is-active');

export async function registerViaUi(page: Page, user: UiCustomer): Promise<void> {
  await page.goto('/register');
  const form = activePane(page);
  await form.getByLabel('Họ và tên').fill(user.fullName ?? 'Khách Playwright');
  await form.getByLabel('Số điện thoại', { exact: true }).fill(user.phone ?? uniquePhone());
  await form.getByLabel('Email').fill(loginEmailOf(user));
  if (user.city) await form.getByLabel('Khu vực của bạn').selectOption(user.city);
  await form.getByLabel('Mật khẩu', { exact: true }).fill(user.password);
  await form.getByLabel('Nhập lại mật khẩu').fill(user.password);
  await form.getByRole('checkbox', { name: /Tôi đồng ý/ }).check();
  await form.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(page).toHaveURL(/\/login/, { timeout: 20_000 });
  await expect(page.getByText('Đăng ký thành công')).toBeVisible();
}

/** Leaves the first-run needs-profile setup through its "later" path. */
export async function skipOnboarding(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Để sau', exact: true }).click();
  await page.getByRole('button', { name: 'Vẫn để sau' }).click();
}

/** Signs in a UI-registered customer by e-mail. */
export async function loginViaUi(page: Page, user: Pick<UiCustomer, 'username' | 'email' | 'password'>, landing: RegExp = /\/$/): Promise<void> {
  if (!/\/login/.test(page.url())) await page.goto('/login');
  const form = activePane(page);
  await form.getByLabel('Email hoặc số điện thoại').fill(loginEmailOf(user));
  await form.getByLabel('Mật khẩu', { exact: true }).fill(user.password);
  await form.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL((url) => landing.test(url.href) || url.pathname === '/onboarding', { timeout: 20_000 });
  if (new URL(page.url()).pathname === '/onboarding') await skipOnboarding(page);
  await expect(page).toHaveURL(landing, { timeout: 20_000 });
}

/** Register, then sign in through the login page (the real customer flow). */
export async function registerAndLogin(page: Page, user: UiCustomer): Promise<void> {
  await registerViaUi(page, user);
  await loginViaUi(page, user);
}

/** One staff sign-in for every role; the account decides what the portal unlocks. */
export async function staffLoginViaUi(page: Page, user: { username: string; password: string }): Promise<void> {
  await page.goto('/staff/login');
  await page.getByLabel('Tên đăng nhập').fill(user.username);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(user.password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/staff$/, { timeout: 20_000 });
}
