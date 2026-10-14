/** Staff portal helpers: claim a pooled lead from the notification bell. */
import { expect, type Page } from '@playwright/test';

export async function openBell(page: Page): Promise<void> {
  const bell = page.getByRole('button', { name: /^Thông báo/ });
  if ((await bell.getAttribute('aria-expanded')) !== 'true') await bell.click();
  await expect(page.getByRole('dialog', { name: 'Thông báo' })).toBeVisible();
}

/** The bell item for one customer (newest first). */
export function bellItem(page: Page, customerName: string) {
  return page.getByRole('dialog', { name: 'Thông báo' }).getByRole('listitem').filter({ hasText: customerName }).first();
}

/** New leads wait in the showroom pool until a consultant claims them. */
export async function claimFromBell(page: Page, customerName: string): Promise<void> {
  await openBell(page);
  const item = bellItem(page, customerName);
  await item.getByRole('button', { name: 'Nhận lead' }).click({ timeout: 20_000 });
  // Claimed: the claim button gives way to the link into the lead.
  await expect(item.getByRole('link', { name: 'Mở lead →' })).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press('Escape');
}
