/**
 * Guest quota + AI→consultant handoff E2E (REQUEST PARTs 2 & 5).
 * Real frontend + real backend; quota enforced server-side
 * (GUEST_CHAT_LIMIT_REACHED), handoff surfaces lead/test-drive actions.
 */
import { test, expect, type Page } from '@playwright/test';
import { registerAndLogin } from './helpers/auth';

test.setTimeout(300_000);

async function openCopilot(page: Page) {
  await page.locator('.fchat-fab').click();
  await expect(page.getByPlaceholder('Hỏi về xe VinFast…')).toBeVisible({ timeout: 10_000 });
}

async function sendChat(page: Page, text: string) {
  const input = page.getByPlaceholder('Hỏi về xe VinFast…');
  const aiCount = () => page.locator('.vf-msg--ai').count();
  const userCount = () => page.locator('.vf-msg--user').count();
  const aiBefore = await aiCount();
  const userBefore = await userCount();
  await input.fill(text);
  await input.press('Enter');
  await expect.poll(userCount, { timeout: 8_000 }).toBeGreaterThan(userBefore);
  await expect.poll(aiCount, { timeout: 150_000 }).toBeGreaterThan(aiBefore);
}

test('guest quota: 5 free turns, then a persistent sign-in bar', async ({ page }) => {
  await page.goto('/');
  await openCopilot(page);
  // The free-question count is never shown.
  await expect(page.getByText(/lượt tư vấn miễn phí|câu trước khi đăng nhập/)).toHaveCount(0);
  for (let i = 0; i < 5; i++) {
    await sendChat(page, `Cho tôi hỏi về xe VinFast (${i + 1})`);
  }
  // Last free answer used: the composer becomes the sign-in bar, with nothing to dismiss.
  const gate = page.locator('.fchat__gate');
  await expect(gate).toContainText('Đăng nhập để tiếp tục trò chuyện', { timeout: 10_000 });
  await expect(gate.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
  await expect(gate.getByRole('button', { name: 'Đăng ký' })).toBeVisible();
  await expect(page.getByPlaceholder('Hỏi về xe VinFast…')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Đóng thông báo' })).toHaveCount(0);
  // Still there after closing the dialog, a new conversation and a reload.
  await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).click();
  await expect(gate).toBeVisible();
  await page.reload();
  await page.locator('.fchat-fab').click();
  await expect(page.locator('.fchat__gate')).toBeVisible({ timeout: 10_000 });
});

test('handoff: human-support intent surfaces lead action', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const username = `pw_hand_${stamp}`;
  const password = `pw-${stamp}secret`;
  await registerAndLogin(page, { username: username, password: password });

  await openCopilot(page);
  await sendChat(page, 'Tôi muốn gặp sale để lái thử');
  // Short handoff confirmation (not an essay).
  await expect(page.getByText(/kết nối anh\/chị với tư vấn viên/)).toBeVisible({ timeout: 60_000 });
  // Clear action to create the lead.
  await expect(page.getByRole('button', { name: /Nhờ tư vấn viên/ })).toBeVisible();
});
