import { expect, test, type Page } from '@playwright/test';
import localMedia from '../src/data/vehicleMedia.json' with { type: 'json' };

type MediaAsset = { url: string; color_code: string | null; metadata_json?: { illustrative?: boolean } };
const assetByPath = new Map((localMedia as MediaAsset[]).map((asset) => [asset.url, asset]));

const pathOf = (cssUrl: string) => new URL(cssUrl.replace(/^url\("?|"?\)$/g, ''), 'http://x').pathname;

/** Selects a paint and returns its color record plus a reader for the stage thumbnails' media paths. */
async function selectPaint(page: Page, vehicleId: string, colorName: string) {
  const url = `http://127.0.0.1:8000/api/v1/catalog/vehicles/${vehicleId}`;
  // One retry: the local backend occasionally drops a keep-alive socket under load.
  const detail = await page.request.get(url).catch(() => page.request.get(url)).then((r) => r.json());
  const color = (detail.colors as { id: string; name: string; image_url: string | null }[]).find((c) => c.name === colorName);
  expect(color, `${vehicleId} has paint ${colorName}`).toBeTruthy();
  await page.locator('.vdetail__paint').filter({ hasText: colorName }).first().click();
  const thumbs = page.locator('.vdetail__stage .vdetail__media-strip button');
  const paths = async () => (await thumbs.evaluateAll((buttons) => buttons.map((button) => (button.firstElementChild as HTMLElement).style.backgroundImage))).map(pathOf);
  return { color: color!, thumbs, paths };
}

/**
 * Every thumbnail is the paint's own swatch image or an asset tagged with that paint.
 * Polled because the stage re-renders just after the paint click.
 */
async function expectSameColor(paths: () => Promise<string[]>, color: { id: string; image_url: string | null }, label: string) {
  const offColor = async () => (await paths())
    .filter((path) => path !== color.image_url && assetByPath.get(path)?.color_code !== color.id)
    .map((path) => `${path} is tagged ${assetByPath.get(path)?.color_code}`);
  await expect.poll(offColor, { message: label }).toEqual([]);
}

test('vehicle detail keeps metrics beside a media-only stage and switches specification groups', async ({ page }) => {
  await page.goto('/vehicles/vf_mpv7');
  await expect(page.getByRole('heading', { level: 1, name: 'VF MPV 7', exact: true })).toBeVisible({ timeout: 15_000 });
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
  await expect(page.getByRole('heading', { level: 1, name: 'VF 3', exact: true })).toBeVisible({ timeout: 15_000 });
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
  // The photo cross-fades on paint change; measure once it has settled.
  await expect.poll(async () => {
    const imageBox = await photo.boundingBox();
    const stripBox = await strip.boundingBox();
    return Boolean(imageBox && stripBox && stripBox.y >= imageBox.y + imageBox.height - 2);
  }).toBe(true);
  // The section rail appears once the page scrolls past the hero.
  await page.evaluate(() => window.scrollTo(0, 200));
  await page.getByRole('navigation', { name: 'Các phần của trang' }).getByRole('button', { name: 'Trang bị' }).click();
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
  await expect.poll(() => thumbs.count()).toBeGreaterThanOrEqual(4);
  const urls = (await thumbs.evaluateAll((buttons) => buttons.map((button) => (button.firstElementChild as HTMLElement).style.backgroundImage))).map(pathOf);
  expect(new Set(urls).size).toBe(urls.length);
  const conceptIndex = urls.findIndex((url) => assetByPath.get(url)?.metadata_json?.illustrative);
  if (conceptIndex >= 0) {
    await thumbs.nth(conceptIndex).click();
    await expect(page.locator('.vdetail__concept-note')).toContainText('Phác họa AI');
  }
});

test('selecting VF 3 Solar Ruby shows only red exterior angles and no mixed-color gallery', async ({ page }) => {
  await page.goto('/vehicles/vf3');
  const red = await selectPaint(page, 'vf3', 'Solar Ruby');
  await expect.poll(() => red.thumbs.count()).toBeGreaterThanOrEqual(3);
  await expectSameColor(red.paths, red.color, 'vf3 Solar Ruby');
  // Spec and editorial visuals draw from the vehicle's own photo pool by design
  // (not per paint), so only the paint-driven stage gallery is asserted here.
  const blue = await selectPaint(page, 'vf3', 'Sky Blue');
  await expect(page.locator('.vdetail__stage .vdetail__photo')).toHaveAttribute('src', /vf3_mau_xanh_duong/);
  await expectSameColor(blue.paths, blue.color, 'vf3 Sky Blue');
});

test('VF 3 Summer Yellow includes only reviewed yellow exterior angles', async ({ page }) => {
  await page.goto('/vehicles/vf3');
  const yellow = await selectPaint(page, 'vf3', 'Summer Yellow');
  await expect.poll(() => yellow.thumbs.count()).toBeGreaterThanOrEqual(3);
  await expectSameColor(yellow.paths, yellow.color, 'vf3 Summer Yellow');
});

test('VF 6 Solar Ruby includes its two reviewed red road views', async ({ page }) => {
  await page.goto('/vehicles/vf6');
  const red = await selectPaint(page, 'vf6', 'Solar Ruby');
  await expect.poll(() => red.thumbs.count()).toBeGreaterThanOrEqual(3);
  await expectSameColor(red.paths, red.color, 'vf6 Solar Ruby');
  const urls = await red.paths();
  expect(urls.some((url) => url.includes('exterior-reviewed-20261008-2'))).toBeTruthy();
  expect(urls.some((url) => url.includes('exterior-reviewed-20261008-5'))).toBeTruthy();
});

test('reviewed same-color views fill multi-angle color galleries across models', async ({ page }) => {
  test.setTimeout(120_000);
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
    const paint = await selectPaint(page, vehicle, color);
    await expect.poll(() => paint.thumbs.count(), { message: `${vehicle} ${color}` }).toBeGreaterThanOrEqual(3);
    await expectSameColor(paint.paths, paint.color, `${vehicle} ${color}`);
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
  const white = await selectPaint(page, 'vfe34', 'Brahminy White');
  await expect(photo).not.toHaveAttribute('src', /vfe34_vinfast_blue\.webp/);
  const photoPath = new URL((await photo.getAttribute('src'))!, 'http://x').pathname;
  expect(photoPath === white.color.image_url || assetByPath.get(photoPath)?.color_code === white.color.id, photoPath).toBeTruthy();
});

test('VF Wild red selection keeps its red desert angles together', async ({ page }) => {
  await page.goto('/vehicles/vf_wild');
  const red = await selectPaint(page, 'vf_wild', 'Solar Ruby');
  await expect.poll(() => red.thumbs.count()).toBeGreaterThanOrEqual(3);
  await expectSameColor(red.paths, red.color, 'vf_wild Solar Ruby');
  const urls = await red.paths();
  expect(urls.some((url) => url.includes('exterior-dust-rear'))).toBeTruthy();
  expect(urls.some((url) => url.includes('exterior-canyon-rear'))).toBeTruthy();
});

// Vertical CSS snap was removed on purpose (it fought the wheel pager); the
// pager is covered by "one downward page scroll lands on the next detail chapter".
test('color cards and large media keep fixed geometry', async ({ page }) => {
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
  test.setTimeout(240_000); // one full detail page per catalog vehicle
  const response = await page.request.get('/api/v1/catalog/vehicles?page_size=100&include_inactive=true');
  expect(response.ok()).toBeTruthy();
  const vehicles = (await response.json()).items.filter((vehicle: { id: string }) => vehicle.id !== 'vinbus');
  for (const vehicle of vehicles) {
    await page.goto(`/vehicles/${vehicle.id}`);
    await expect(page.getByRole('heading', { level: 1, name: vehicle.name })).toBeVisible({ timeout: 15_000 });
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
