/**
 * UI auth helpers for the 2026-10 sign-in flow: registration collects
 * contact data and a confirmed password, then sends the user to /login;
 * a customer sign-in without a protected target lands on "/".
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

export async function registerViaUi(page: Page, user: UiCustomer): Promise<void> {
  await page.goto('/register');
  await page.getByLabel('Họ và tên').fill(user.fullName ?? 'Khách Playwright');
  await page.getByLabel('Số điện thoại', { exact: true }).fill(user.phone ?? uniquePhone());
  await page.getByLabel('Email', { exact: true }).fill(user.email ?? `${user.username}@example.com`);
  if (user.city) await page.getByLabel('Khu vực của bạn').selectOption(user.city);
  await page.getByLabel('Tên đăng nhập').fill(user.username);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(user.password);
  await page.getByLabel('Nhập lại mật khẩu').fill(user.password);
  await page.getByRole('checkbox', { name: /Tôi đồng ý/ }).check();
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(page).toHaveURL(/\/login/, { timeout: 20_000 });
  await expect(page.getByText('Đăng ký thành công')).toBeVisible();
}

export async function loginViaUi(page: Page, user: Pick<UiCustomer, 'username' | 'password'>, landing: RegExp = /\/$/): Promise<void> {
  if (!/\/login/.test(page.url())) await page.goto('/login');
  await page.getByLabel('Email, số điện thoại hoặc tên đăng nhập').fill(user.username);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(user.password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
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
