import { expect, test } from '@playwright/test';

test('home keeps all editorial sections and a working FAQ', async ({ page }) => {
  await page.goto('/');
  for (const selector of ['.home-featured', '.home-bento', '.home-testimonials', '.home-team', '.home-blog', '.v-cta-banner', '.home-faq']) {
    const section = page.locator(selector);
    await section.scrollIntoViewIfNeeded();
    await expect(section).toBeVisible();
  }
  await expect(page.locator('.home-bento__tile')).toHaveCount(5);
  await expect(page.locator('.home-team__card')).toHaveCount(2);
  await expect(page.locator('.home-blog__card')).toHaveCount(2);
  for (const button of await page.locator('.home-testimonials__controls button').all()) await expect(button).toBeDisabled();
  const question = page.getByRole('button', { name: 'Tôi đăng ký lái thử ở đâu?' });
  await question.click();
  await expect(question).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText(/ngày bạn chọn chưa phải lịch hẹn/)).toBeVisible();
  await question.click();
  await expect(question).toHaveAttribute('aria-expanded', 'false');
});

test('public pages retain one shared booking banner', async ({ page }) => {
  test.setTimeout(120_000); // eight full page loads
  for (const route of ['/', '/catalog', '/vehicles/vf9', '/compare', '/tco', '/test-drive', '/missing-page', '/consultant/login']) {
    await page.goto(route);
    const banner = page.locator('.v-cta-banner');
    await expect(banner).toHaveCount(1, { timeout: 20000 });
    await banner.scrollIntoViewIfNeeded();
    const link = banner.getByRole('link', { name: 'Đặt lịch lái thử' });
    await expect(link).toHaveAttribute('href', /\/test-drive/);
  }
});

test('mobile editorial blocks stack without overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('.home-team').scrollIntoViewIfNeeded();
  const cards = await page.locator('.home-team__card').evaluateAll((els) => els.map((el) => {
    const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, bottom: r.bottom };
  }));
  expect(cards[0].left).toBeCloseTo(cards[1].left, 0);
  expect(cards[1].top).toBeGreaterThan(cards[0].bottom);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Mở menu', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Điều hướng di động' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Điều hướng di động' }).getByRole('link', { name: 'Đặt lịch lái thử' }).click();
  await expect(page).toHaveURL(/\/test-drive/);
});
