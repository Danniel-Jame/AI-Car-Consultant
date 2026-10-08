import { expect, test } from '@playwright/test';

test('vehicle detail keeps metrics beside a media-only stage and switches specification groups', async ({ page }) => {
  await page.goto('/vehicles/vf_mpv7');
  await expect(page.getByRole('heading', { name: 'VF MPV 7', exact: true })).toBeVisible();
  await expect(page.locator('.vdetail__stage .vdetail__float')).toHaveCount(0);
  await expect(page.locator('.vdetail__intro .vdetail__summary')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Khám phá chi tiết xe' })).toHaveCount(0);
  await expect(page.locator('.vdetail__intro-actions')).toHaveCount(0);
  const specs = page.getByRole('region', { name: 'Thông số theo nhóm' });
  await expect(specs.getByRole('tablist')).toBeVisible();
  await specs.getByRole('tab', { name: /Pin|Sạc/i }).click();
  await expect(specs.getByRole('tabpanel')).toBeVisible();
  await expect(specs.getByRole('tab', { name: /Pin|Sạc/i })).toHaveAttribute('aria-selected', 'true');
});

test('detail showroom exposes every paint, keeps thumbnails below the complete image, and navigates to sections', async ({ page }) => {
  await page.goto('/vehicles/vf3');
  await expect(page.getByRole('heading', { name: 'VF 3', exact: true })).toBeVisible();
  const config = page.locator('.vdetail__config-scroll');
  expect(await config.evaluate((node) => node.scrollHeight <= node.clientHeight + 2)).toBeTruthy();
  const paints = page.locator('.vdetail__paint-options');
  expect(await paints.evaluate((node) => node.scrollWidth <= node.clientWidth + 2)).toBeTruthy();
  const paintsBox = await paints.boundingBox();
  expect(paintsBox && paintsBox.y + paintsBox.height <= page.viewportSize()!.height + 2).toBeTruthy();
  await page.locator('.vdetail__paint').filter({ hasText: 'Solar Ruby' }).click();
  const photo = page.locator('.vdetail__stage .vdetail__photo');
  const strip = page.locator('.vdetail__stage .vdetail__media-strip');
  await expect(strip).toBeVisible();
  await expect(photo).toBeVisible();
  const imageBox = await photo.boundingBox();
  const stripBox = await strip.boundingBox();
  expect(imageBox && stripBox && stripBox.y >= imageBox.y + imageBox.height - 2).toBeTruthy();
  await page.getByRole('navigation', { name: 'Đi tới nội dung xe' }).getByRole('button', { name: 'Cấu hình & trang bị' }).click();
  await expect(page.getByRole('region', { name: 'Thông số theo nhóm' })).toBeInViewport();
});

test('specification showcase keeps one frame size as content groups change', async ({ page }) => {
  await page.goto('/vehicles/vf3');
  await page.locator('.vdetail__paint').filter({ hasText: 'Solar Ruby' }).click();
  const specs = page.getByRole('region', { name: 'Thông số theo nhóm' });
  const frame = specs.locator('.vdetail__spec-content');
  const before = await frame.boundingBox();
  const firstVisual = await specs.locator('.vdetail__spec-visual').evaluate((node) => getComputedStyle(node).backgroundImage);
  const tabs = specs.getByRole('tab');
  if (await tabs.count() > 1) await tabs.nth(1).click();
  const after = await frame.boundingBox();
  expect(before && after && Math.abs(before.height - after.height) < 2).toBeTruthy();
  if (await tabs.count() > 1) expect(await specs.locator('.vdetail__spec-visual').evaluate((node) => getComputedStyle(node).backgroundImage)).not.toBe(firstVisual);
});

test('VF 3 interior gallery offers four distinct views and labels illustrative concepts', async ({ page }) => {
  await page.goto('/vehicles/vf3');
  await page.getByRole('group', { name: 'Chọn góc xem xe' }).getByRole('button', { name: /^Nội thất/ }).click();
  const thumbs = page.locator('.vdetail__stage .vdetail__media-strip button');
  await expect(thumbs).toHaveCount(4);
  const urls = await thumbs.evaluateAll((buttons) => buttons.map((button) => (button.firstElementChild as HTMLElement).style.backgroundImage));
  expect(new Set(urls).size).toBe(4);
  await thumbs.last().click();
  await expect(page.locator('.vdetail__concept-note')).toContainText('Phác họa AI');
});

test('selecting VF 3 Solar Ruby shows only red exterior angles and no mixed-color gallery', async ({ page }) => {
  await page.goto('/vehicles/vf3');
  await page.locator('.vdetail__paint').filter({ hasText: 'Solar Ruby' }).click();
  const thumbs = page.locator('.vdetail__stage .vdetail__media-strip button');
  await expect(thumbs).toHaveCount(3);
  const urls = await thumbs.evaluateAll((buttons) => buttons.map((button) => (button.firstElementChild as HTMLElement).style.backgroundImage));
  expect(urls.every((url) => url.includes('solar_ruby') || url.includes('mau_do'))).toBeTruthy();
  const specImage = await page.locator('.vdetail__spec-visual').evaluate((node) => (node as HTMLElement).style.backgroundImage);
  expect(specImage.includes('solar_ruby') || specImage.includes('mau_do')).toBeTruthy();
  const bannerImage = await page.locator('.vdetail__editorial-banner').evaluate((node) => (node as HTMLElement).style.backgroundImage);
  expect(bannerImage.includes('solar_ruby') || bannerImage.includes('mau_do')).toBeTruthy();
  await thumbs.nth(1).click();
  await expect(page.locator('.vdetail__concept-note')).toContainText('Phác họa AI');
  await page.locator('.vdetail__paint').filter({ hasText: 'Sky Blue' }).click();
  await expect(page.locator('.vdetail__stage .vdetail__media-strip button')).toHaveCount(0);
  await expect(page.locator('.vdetail__stage .vdetail__photo')).toHaveAttribute('src', /vf3_mau_xanh_duong/);
});

test('VF 3 Summer Yellow includes only reviewed yellow exterior angles', async ({ page }) => {
  await page.goto('/vehicles/vf3');
  await page.locator('.vdetail__paint').filter({ hasText: 'Summer Yellow' }).click();
  const thumbs = page.locator('.vdetail__stage .vdetail__media-strip button');
  await expect(thumbs).toHaveCount(3);
  const urls = await thumbs.evaluateAll((buttons) => buttons.map((button) => (button.firstElementChild as HTMLElement).style.backgroundImage));
  expect(urls.every((url) => url.includes('mau_vang') || url.includes('exterior-reviewed-20261008-1') || url.includes('exterior-reviewed-20261008-3'))).toBeTruthy();
});

test('VF 6 Solar Ruby includes its two reviewed red road views', async ({ page }) => {
  await page.goto('/vehicles/vf6');
  await page.locator('.vdetail__paint').filter({ hasText: 'Solar Ruby' }).click();
  const thumbs = page.locator('.vdetail__stage .vdetail__media-strip button');
  await expect(thumbs).toHaveCount(3);
  const urls = await thumbs.evaluateAll((buttons) => buttons.map((button) => (button.firstElementChild as HTMLElement).style.backgroundImage));
  expect(urls.some((url) => url.includes('exterior-reviewed-20261008-2'))).toBeTruthy();
  expect(urls.some((url) => url.includes('exterior-reviewed-20261008-5'))).toBeTruthy();
});

test('reviewed same-color views fill multi-angle color galleries across models', async ({ page }) => {
  for (const [vehicle, color] of [
    ['vf2', 'Infinity Blanc'],
    ['vf_mpv7', 'Introspective Brown'],
    ['minio_green', 'Rose Metallic'],
    ['minio_green', 'Tropical Jade'],
    ['vf7', 'Zenith Grey'],
    ['vf7', 'Solar Ruby'],
    ['vf9', 'Jet Black'],
    ['vf9', 'Solar Ruby'],
  ]) {
    await page.goto(`/vehicles/${vehicle}`);
    await page.locator('.vdetail__paint').filter({ hasText: color }).first().click();
    await expect(page.locator('.vdetail__stage .vdetail__media-strip button'), `${vehicle} ${color}`).toHaveCount(3);
  }
});

test('VF e34 displays verified launch color renders upon color selection', async ({ page }) => {
  await page.goto('/vehicles/vfe34');
  await expect(page.getByRole('heading', { level: 1, name: 'VF e34' })).toBeVisible();
  const blueButton = page.locator('.vdetail__paint').filter({ hasText: 'VinFast Blue' });
  await expect(blueButton).toBeVisible();
  await blueButton.click();
  const photo = page.locator('.vdetail__stage .vdetail__photo');
  await expect(photo).toHaveAttribute('src', /vfe34_vinfast_blue\.webp/);
  const whiteButton = page.locator('.vdetail__paint').filter({ hasText: 'Brahminy White' });
  await whiteButton.click();
  await expect(photo).toHaveAttribute('src', /vfe34_brahminy_white\.webp/);
});

test('VF Wild red selection keeps its red desert angles together', async ({ page }) => {
  await page.goto('/vehicles/vf_wild');
  await page.locator('.vdetail__paint').filter({ hasText: 'Solar Ruby' }).click();
  const thumbs = page.locator('.vdetail__stage .vdetail__media-strip button');
  await expect(thumbs).toHaveCount(3);
  const urls = await thumbs.evaluateAll((buttons) => buttons.map((button) => (button.firstElementChild as HTMLElement).style.backgroundImage));
  expect(urls.some((url) => url.includes('exterior-dust-rear'))).toBeTruthy();
  expect(urls.some((url) => url.includes('exterior-canyon-rear'))).toBeTruthy();
});

test('color cards and large media keep fixed geometry, and scrolling snaps to detail sections', async ({ page }) => {
  await page.goto('/vehicles/vf5');
  const cards = page.locator('.vdetail__paint');
  await expect(cards.first()).toBeVisible();
  const heights = await cards.evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().height)));
  expect(new Set(heights).size).toBe(1);
  const stage = page.locator('.vdetail__stage');
  const before = await stage.boundingBox();
  await cards.last().click();
  const after = await stage.boundingBox();
  expect(before && after && Math.abs(before.height - after.height) < 2).toBeTruthy();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType)).toContain('y');
});

test('one downward page scroll lands on the next detail chapter', async ({ page }) => {
  await page.goto('/vehicles/vf3');
  await expect(page.locator('.vdetail__paint').first()).toBeVisible();
  await page.mouse.wheel(0, 950);
  await expect.poll(() => page.locator('#vehicle-technical').evaluate((node) => Math.round(node.getBoundingClientRect().top)), { timeout: 4000 }).toBeLessThan(145);
});

test('comparison marks different rows by color without repeating a difference badge', async ({ page }) => {
  await page.goto('/compare?ids=vf9_eco,limo_green_sl1vv');
  await expect(page.locator('.cmp__table').first()).toBeVisible();
  await expect(page.locator('.cmp__table .is-diff').first()).toBeVisible();
  await expect(page.locator('.cmp__table .is-diff').first().getByText('Khác biệt')).toHaveCount(0);
  await expect(page.getByText(/Quãng đường ⚠️ chuẩn đo khác nhau/)).toHaveCount(0);
  await expect(page.getByText(/vf9_eco: WLTP/)).toHaveCount(0);
});

test('catalog desktop filter rail stays sticky while the car list scrolls', async ({ page }) => {
  await page.goto('/catalog');
  const rail = page.locator('.inv__sidebar');
  await expect(rail).toBeVisible();
  expect(await rail.evaluate((node) => getComputedStyle(node).position)).toBe('sticky');
  await page.locator('.inv__grid').scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 600);
  const railBox = await rail.boundingBox();
  expect(railBox).not.toBeNull();
  expect(railBox!.y).toBeGreaterThanOrEqual(0);
  expect(railBox!.y).toBeLessThan(150);
});

test('all passenger and cargo detail pages keep exterior/interior controls without horizontal overflow', async ({ page }) => {
  test.setTimeout(120_000);
  const response = await page.request.get('/api/v1/catalog/vehicles?page_size=100&include_inactive=true');
  expect(response.ok()).toBeTruthy();
  const vehicles = (await response.json()).items.filter((vehicle: { id: string }) => vehicle.id !== 'vinbus');
  for (const vehicle of vehicles) {
    await page.goto(`/vehicles/${vehicle.id}`);
    await expect(page.getByRole('heading', { level: 1, name: vehicle.name })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Chọn góc xem xe' }).getByRole('button', { name: /^Ngoại thất/ })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Chọn góc xem xe' }).getByRole('button', { name: /^Nội thất/ })).toBeVisible();
    const paintOptions = page.locator('.vdetail__paint-options');
    if (await paintOptions.count()) {
      expect(await paintOptions.evaluate((node) => node.scrollWidth <= node.clientWidth + 2), `${vehicle.id}: hidden paints`).toBeTruthy();
    }
    const featureImages = await page.locator('.vdetail__highlight-img').evaluateAll((images) => images.map((image) => image.getAttribute('src')));
    expect(new Set(featureImages).size, `reused feature image on ${vehicle.id}`).toBe(featureImages.length);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), vehicle.id).toBeTruthy();
  }
});
