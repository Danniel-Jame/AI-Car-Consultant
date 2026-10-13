/**
 * CUSTOMER browser E2E — real frontend + real backend + real PostgreSQL.
 * Only the LLM provider is external; assertions are structural (counts,
 * persisted fields, backend-shaped data), never exact model prose.
 */
import { test, expect, type Page } from '@playwright/test';
import { registerAndLogin } from './helpers/auth';

const CUSTOMER = {
  username: `pw_cust_${Date.now().toString(36)}`,
  password: `pw-${Math.random().toString(36).slice(2, 12)}`,
};

test.setTimeout(540_000);

async function openCopilot(page: Page) {
  // Single global AI entry: the floating V button (header button removed).
  await page.locator('.fchat-fab').click();
  await expect(page.getByPlaceholder('Hỏi về xe VinFast…')).toBeVisible({ timeout: 10_000 });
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
  await expect(page.getByRole('heading', { name: 'Tìm chiếc VinFast phù hợp với' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dấu ấn riêng.' })).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: 'test-results/customer-home.png' });

  // 2. Catalog + backend filter (sidebar preset → URL sync)
  await page.goto('/catalog');
  await expect(page.getByRole('heading', { name: 'Khám phá dòng xe VinFast.' })).toBeVisible();
  // Catalog now sorts by passenger capacity, so VF 9 may be on a later page.
  // Search proves that the complete catalog remains reachable independently
  // of the first page's ordering.
  const catalogSearch = page.getByRole('searchbox', { name: 'Tìm mẫu xe theo tên' });
  await catalogSearch.fill('VF 9');
  await expect(page.getByText('VF 9', { exact: false }).first()).toBeVisible({ timeout: 15_000 });
  await catalogSearch.clear();
  await page.getByRole('button', { name: 'Dưới 900 triệu' }).click();
  await expect(page.getByText('VF 9', { exact: false })).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByText('VF 3', { exact: false }).first()).toBeVisible();
  await expect(page).toHaveURL(/max_price=900000000/);
  await page.screenshot({ path: 'test-results/customer-catalog.png' });

  // 3. Vehicle detail showroom
  await page.goto('/vehicles/vf8');
  await expect(page.getByRole('heading', { name: 'VF 8' }).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('tab', { name: /Plus/ }).first()).toBeVisible();
  await page.screenshot({ path: 'test-results/customer-vehicle.png' });

  // 4-5. Guest chats freely, then registers (guest history merges in)
  await openCopilot(page);
  await page.keyboard.press('Escape');
  // Registration → login page → home (the 2026-10 flow).
  await registerAndLogin(page, { ...CUSTOMER, city: 'hn' });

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
  await expect(page.getByText(/Mẫu xe phù hợp nhất \(\d+\)/)).toBeVisible({ timeout: 180_000 });
  await page.screenshot({ path: 'test-results/customer-chat.png' });
  await page.keyboard.press('Escape');

  // 7. Profile persists (backend source of truth)
  await page.goto('/profile');
  await expect(page.getByText(/900/)).toBeVisible({ timeout: 15_000 });

  // 8. Recommendations page renders engine output
  await page.goto('/recommendations');
  await expect(page.getByText('Gợi ý phù hợp với bạn')).toBeVisible({ timeout: 90_000 });
  await page.screenshot({ path: 'test-results/customer-recommendations.png' });

  // 9. Backend compare
  await page.goto('/compare?ids=vf8_eco,vf6_plus');
  await expect(page.getByText('Giá niêm yết').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Khác biệt').first()).toBeVisible();
  await page.screenshot({ path: 'test-results/customer-compare.png' });

  // 10. Backend TCO (explicit consumption assumption)
  await page.goto('/tco?variant=vf8_eco');
  await page.getByRole('button', { name: 'Sử dụng dài hạn' }).click();
  await page.getByLabel(/Mức tiêu thụ điện/).fill('17');
  await page.getByLabel(/Quãng đường mỗi tháng/).fill('1200');
  await page.getByLabel(/Đơn giá điện sạc/).fill('3000');
  await page.getByRole('button', { name: '5 năm' }).click();
  await expect(page.getByText('Tổng chi phí sở hữu sau 5 năm')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/DỰ TOÁN DÀI HẠN/)).toBeVisible();
  await page.screenshot({ path: 'test-results/customer-tco.png' });

  // 11. Contact page → my-leads confirmation
  await page.goto('/contact?vehicle=vf8');
  await page.getByLabel('Họ tên').fill('PW Customer');
  await page.getByLabel('Số điện thoại').fill('0900000111');
  await page.getByRole('checkbox', { name: /đồng ý để VinFast liên hệ tư vấn/ }).check();
  await page.getByRole('button', { name: 'GỬI YÊU CẦU TƯ VẤN' }).click();
  await expect(page.getByText(/Mã yêu cầu/)).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: /Xem yêu cầu/ }).click();
  await expect(page).toHaveURL(/\/my-leads/);
  await expect(page.getByRole('heading', { name: 'Hồ sơ tư vấn' })).toBeVisible();
  await expect(page.getByText('VF 8').first()).toBeVisible();

  // 12. Test-drive booking (single form; preserves vehicle context)
  await page.goto('/test-drive?variant=vf8_eco');
  await expect(page.locator('#td-variant')).toHaveValue('vf8_eco');
  await page.getByLabel('Họ tên').fill('PW Customer');
  await page.getByLabel('Số điện thoại').fill('0900000111');
  await page.getByLabel('Tỉnh / Thành phố').selectOption('hn');
  await page.getByRole('radio', { name: /VinFast Phạm Văn Đồng/ }).check();
  const future = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);
  await page.getByLabel('Ngày mong muốn').fill(future);
  await page.getByLabel('Khung giờ mong muốn').selectOption('10:00-12:00');
  await page.getByRole('checkbox', { name: /đồng ý để VinFast liên hệ/ }).check();
  await page.locator('.tdrive__form button[type=submit]').click();
  await expect(page.getByText(/Mã đặt lịch/).first()).toBeVisible({ timeout: 30_000 });

  // 13. Feedback on an AI answer (non-blocking)
  await openCopilot(page);
  await page.getByRole('button', { name: '👍' }).first().click();

  // 14. Reload → persisted profile survives
  await page.goto('/profile');
  await page.reload();
  await expect(page.getByText(/900/)).toBeVisible({ timeout: 15_000 });
});
