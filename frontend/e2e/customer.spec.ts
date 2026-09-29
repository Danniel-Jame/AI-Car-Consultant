/**
 * CUSTOMER browser E2E — real frontend + real backend + real PostgreSQL.
 * Only the LLM provider is external; assertions are structural (counts,
 * persisted fields, backend-shaped data), never exact model prose.
 */
import { test, expect, type Page } from '@playwright/test';

const CUSTOMER = {
  username: `pw_cust_${Date.now().toString(36)}`,
  password: `pw-${Math.random().toString(36).slice(2, 12)}`,
};

test.setTimeout(540_000);

async function openCopilot(page: Page) {
  await page.getByRole('button', { name: /AI Assistant/ }).first().click();
  await expect(page.getByPlaceholder('Hỏi về xe VinFast…')).toBeVisible({ timeout: 10_000 });
}

async function openCopilotExpectLogin(page: Page) {
  await page.getByRole('button', { name: /AI Assistant/ }).first().click();
  await expect(page.getByText('Đăng nhập để trò chuyện')).toBeVisible({ timeout: 10_000 });
}

async function sendChat(page: Page, text: string) {
  const input = page.getByPlaceholder('Hỏi về xe VinFast…');
  const aiCount = () => page.locator('.vf-msg--ai').count();
  const userCount = () => page.locator('.vf-msg--user').count();
  // Up to 3 attempts: a send is accepted iff a user bubble appears
  // (synchronous in handleSend). Retries only cover swallowed sends;
  // the reply assertion still requires a real backend response.
  for (let attempt = 0; attempt < 3; attempt++) {
    const aiBefore = await aiCount();
    const userBefore = await userCount();
    await input.fill(text);
    await expect(input).toHaveValue(text, { timeout: 10_000 });
    await input.press('Enter');
    const started = await expect
      .poll(userCount, { timeout: 8_000 })
      .toBeGreaterThan(userBefore)
      .then(() => true)
      .catch(() => false);
    if (!started) continue;
    await expect.poll(aiCount, { timeout: 150_000 }).toBeGreaterThan(aiBefore);
    return;
  }
  throw new Error(`chat send never accepted: ${text}`);
}

test('customer full journey: browse → consult → compare → TCO → lead → drive → feedback', async ({
  page,
}) => {
  // 1. Homepage
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /phù hợp với bạn/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /nổi bật/ })).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: 'test-results/customer-home.png' });

  // 2. Catalog + backend filter (toolbar dropdown + synced input)
  await page.goto('/catalog');
  await expect(page.getByRole('heading', { name: /Danh sách xe/ })).toBeVisible();
  await expect(page.getByText('VF 9', { exact: false }).first()).toBeVisible({ timeout: 15_000 });
  await page.getByRole('toolbar').getByRole('button', { name: 'Giá' }).click();
  await page.getByLabel('Tối đa (triệu)').fill('800');
  await page.keyboard.press('Escape');
  await expect(page.getByText('VF 9', { exact: false })).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByText('VF 3', { exact: false }).first()).toBeVisible();
  await page.screenshot({ path: 'test-results/customer-catalog.png' });

  // 3. Vehicle detail showroom
  await page.goto('/vehicles/vf8');
  await expect(page.getByRole('heading', { name: 'VF 8' }).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('tab', { name: /PLUS/ }).first()).toBeVisible();
  await page.screenshot({ path: 'test-results/customer-vehicle.png' });

  // 4-5. Copilot requires auth → register
  await openCopilotExpectLogin(page);
  await expect(page.getByText('Đăng nhập để trò chuyện')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.goto('/register');
  await page.getByLabel('Tên đăng nhập').fill(CUSTOMER.username);
  await page.getByLabel('Mật khẩu').fill(CUSTOMER.password);
  await page.getByRole('button', { name: 'Đăng ký', exact: true }).click();
  await expect(page).toHaveURL(/\/profile/, { timeout: 15_000 });

  // 6. Multi-turn consultation (structural: one assistant reply per turn)
  await openCopilot(page);
  for (const turn of [
    'Ngân sách tối đa 900 triệu',
    'Gia đình 4 người, cần 5 chỗ',
    'Chủ yếu đi trong thành phố',
    'Mỗi ngày đi 40 km',
    'Chỉ sạc trạm công cộng',
  ]) {
    await sendChat(page, turn);
  }
  await sendChat(page, 'Tư vấn xe phù hợp');
  await expect(page.getByText(/Gợi ý cho bạn · \d+ xe/)).toBeVisible({ timeout: 180_000 });
  await page.screenshot({ path: 'test-results/customer-chat.png' });
  await page.keyboard.press('Escape');

  // 7. Profile persists (backend source of truth)
  await page.goto('/profile');
  await expect(page.getByText(/900/)).toBeVisible({ timeout: 15_000 });

  // 8. Recommendations page renders engine output
  await page.goto('/recommendations');
  await expect(page.getByText('Đề xuất hàng đầu')).toBeVisible({ timeout: 90_000 });
  await page.screenshot({ path: 'test-results/customer-recommendations.png' });

  // 9. Backend compare
  await page.goto('/compare?ids=vf8_eco,vf6_plus');
  await expect(page.getByText('Giá niêm yết').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Khác biệt').first()).toBeVisible();
  await page.screenshot({ path: 'test-results/customer-compare.png' });

  // 10. Backend TCO (explicit consumption assumption)
  await page.goto('/tco?variant=vf8_eco');
  await page.getByLabel(/Mức tiêu thụ/).fill('17');
  await page.getByRole('button', { name: 'Tính chi phí' }).click();
  await expect(page.getByText('Chi phí sạc mỗi tháng')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/ƯỚC TÍNH/)).toBeVisible();
  await page.screenshot({ path: 'test-results/customer-tco.png' });

  // 11. Lead handoff → my-leads confirmation
  await page.goto('/vehicles/vf8');
  await page.getByRole('button', { name: 'Liên hệ tư vấn' }).click();
  await page.getByLabel('Họ tên').fill('PW Customer');
  await page.getByLabel('Số điện thoại').fill('0900000111');
  await page.getByRole('button', { name: 'Gửi yêu cầu' }).click();
  await expect(page.getByText(/Mã yêu cầu/)).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: /Xem yêu cầu/ }).click();
  await expect(page).toHaveURL(/\/my-leads/);
  await expect(page.getByText('vf8')).toBeVisible();

  // 12. Test-drive booking
  await page.goto('/vehicles/vf8');
  await page.getByRole('button', { name: 'Đặt lái thử' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Phiên bản').selectOption('vf8_eco');
  await dialog.getByLabel('Họ tên').fill('PW Customer');
  await dialog.getByLabel('Số điện thoại').fill('0900000111');
  const future = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);
  await dialog.getByLabel('Ngày mong muốn').fill(future);
  await dialog.getByRole('button', { name: 'Xác nhận đặt lịch' }).click();
  await expect(dialog.getByText(/Mã đặt lịch/)).toBeVisible({ timeout: 30_000 });
  await dialog.getByRole('button', { name: 'Hoàn tất' }).click();

  // 13. Feedback on an AI answer (non-blocking)
  await openCopilot(page);
  await page.getByRole('button', { name: 'Hài lòng' }).first().click();

  // 14. Reload → persisted profile survives
  await page.goto('/profile');
  await page.reload();
  await expect(page.getByText(/900/)).toBeVisible({ timeout: 15_000 });
});
