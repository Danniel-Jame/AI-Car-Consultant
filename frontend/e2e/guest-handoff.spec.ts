/**
 * Guest quota + AI→consultant handoff E2E (REQUEST PARTs 2 & 5).
 * Real frontend + real backend; quota enforced server-side
 * (GUEST_CHAT_LIMIT_REACHED), handoff surfaces lead/test-drive actions.
 */
import { test, expect, type Page } from '@playwright/test';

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

test('guest quota: 5 free turns, then gated login', async ({ page }) => {
  await page.goto('/');
  await openCopilot(page);
  // Quota notice before any turn.
  await expect(page.getByText(/hỏi AI 5 câu trước khi đăng nhập/)).toBeVisible({ timeout: 10_000 });
  for (let i = 0; i < 5; i++) {
    await sendChat(page, `Cho tôi hỏi về xe VinFast (${i + 1})`);
  }
  // Remaining-turn countdown rendered after turns.
  await expect(page.getByText(/Còn \d+ lượt tư vấn miễn phí/)).toBeVisible({ timeout: 10_000 });
  // Sixth turn is server-rejected with the gated state.
  const input = page.getByPlaceholder('Hỏi về xe VinFast…');
  await input.fill('Thêm một câu nữa');
  await input.press('Enter');
  await expect(page.getByText(/dùng hết lượt tư vấn miễn phí/)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: 'Đăng nhập' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Đóng thông báo' })).toBeVisible();
});

test('handoff: human-support intent surfaces lead action', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const username = `pw_hand_${stamp}`;
  const password = `pw-${stamp}secret`;
  await page.goto('/register');
  await page.getByLabel('Tên đăng nhập').fill(username);
  await page.getByLabel('Mật khẩu').fill(password);
  await page.getByRole('button', { name: 'Đăng ký', exact: true }).click();
  await expect(page).toHaveURL(/\/profile/, { timeout: 20_000 });

  await openCopilot(page);
  await sendChat(page, 'Tôi muốn gặp sale để lái thử');
  // Short handoff confirmation (not an essay).
  await expect(page.getByText(/kết nối anh\/chị với chuyên viên tư vấn/)).toBeVisible({ timeout: 60_000 });
  // Clear action to create the lead.
  await expect(page.getByRole('button', { name: /Nhờ tư vấn viên/ })).toBeVisible();
});
