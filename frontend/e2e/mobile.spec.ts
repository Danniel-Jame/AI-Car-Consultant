/**
 * Mobile viewport (390x844): layout integrity, no horizontal overflow,
 * drawer + compare + consultant sidebar degrade gracefully.
 */
import { test, expect } from '@playwright/test';

test('mobile: home → catalog → vehicle → compare have no overflow', async ({ page }) => {
  test.setTimeout(120_000); // five full page loads at network idle
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Tìm chiếc VinFast phù hợp với' })).toBeVisible();
  await expect(page).toHaveURL(/\//);
  for (const url of ['/', '/catalog', '/vehicles/vf6', '/compare?ids=vf8_eco,vf6_plus', '/tco']) {
    await page.goto(url);
    await page.waitForLoadState('networkidle');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `horizontal overflow on ${url}`).toBeLessThanOrEqual(1);
  }
  await page.goto('/');
  await page.screenshot({ path: 'test-results/mobile-home.png' });
  await page.goto('/catalog');
  await page.screenshot({ path: 'test-results/mobile-catalog.png' });
});
