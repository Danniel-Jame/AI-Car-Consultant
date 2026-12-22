import { test } from 'node:test';
import assert from 'node:assert/strict';
import { consolidateColors, groupColors, getRoofLabel } from '../src/lib/colorUtils.ts';
import { galleryFrames } from '../src/lib/vehicleDetailMedia.ts';

test('distinct body and roof paints remain separately selectable', () => {
  const colors = [
    { id: 'vf8an_solar_ruby', name: 'Solar Ruby', image_url: '/red.webp' },
    { id: 'vf8an_solar_ruby_black_roof', name: 'Solar Ruby - Black Roof', image_url: '/red-black.webp' },
  ];
  assert.deepEqual(consolidateColors(colors, true).map(c => c.id),
    ['vf8an_solar_ruby', 'vf8an_solar_ruby_black_roof']);
});

test('groupColors consolidates base colors while keeping 2-tone roof variants available', () => {
  const colors = [
    { id: 'vf8an_solar_ruby', name: 'Solar Ruby', image_url: '/red.webp' },
    { id: 'vf8an_solar_ruby_black_roof', name: 'Solar Ruby Body - Jet Black Roof', image_url: '/red-black.webp' },
    { id: 'vf8an_infinity_blanc', name: 'Infinity Blanc', image_url: '/white.webp' },
  ];
  const groups = groupColors(colors);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].baseName, 'Solar Ruby');
  assert.equal(groups[0].combinations.length, 2);
  assert.equal(groups[0].combinations[0].roofLabel, 'Đồng màu thân xe');
  assert.equal(groups[0].combinations[1].roofLabel, 'Nóc Jet Black');
  assert.equal(groups[1].baseName, 'Infinity Blanc');
  assert.equal(groups[1].combinations.length, 1);
});

test('getRoofLabel correctly formats Vietnamese roof labels', () => {
  assert.equal(getRoofLabel('Solar Ruby Body - Jet Black Roof'), 'Nóc Jet Black');
  assert.equal(getRoofLabel('Vitality Orange - Infinity Blanc Roof'), 'Nóc Infinity Blanc');
  assert.equal(getRoofLabel('Infinity Blanc'), 'Đồng màu thân xe');
});

const asset = (url, color_code, asset_type = 'VEHICLE_COLOR', metadata_json = {}) =>
  ({ url, color_code, asset_type, metadata_json });

test('exterior selection excludes other paints, interiors, and assets owned by another vehicle', () => {
  const items = [
    asset('/vehicles/crawl/vf3/red.webp', 'red'),
    asset('/vehicles/crawl/vf3/red-rear.webp', 'red', 'VEHICLE_EXTERIOR'),
    asset('/vehicles/crawl/vf3/white.webp', 'white'),
    asset('/vehicles/crawl/vf5/red.webp', 'red'),
    asset('/shared/wrong.webp', 'red', 'VEHICLE_COLOR', { vehicle_id: 'vf5' }),
    asset('/vehicles/crawl/vf3/interior.webp', null, 'VEHICLE_INTERIOR'),
    asset('/vehicles/crawl/vf3/banner.webp', null, 'VEHICLE_DETAIL_HERO'),
  ];
  assert.deepEqual(galleryFrames(items, null, { vehicleId: 'vf3', colorId: 'red', view: 'exterior' }).map(x => x.url),
    ['/vehicles/crawl/vf3/red.webp', '/vehicles/crawl/vf3/red-rear.webp']);
});

test('missing selected paint stays empty instead of using untagged or foreign photos', () => {
  assert.deepEqual(galleryFrames([asset('/vehicles/crawl/vf3/hero.webp', null, 'VEHICLE_DETAIL_HERO')],
    '/vehicles/crawl/vf5/blue.webp', { vehicleId: 'vf3', colorId: 'blue', view: 'exterior' }), []);
});

test('interior shows shared cabin and selected-paint cabin without foreign trim or duplicates', () => {
  const shared = asset('/vehicles/crawl/vf3/cabin.webp', null, 'VEHICLE_INTERIOR');
  assert.deepEqual(galleryFrames([shared, shared,
    asset('/vehicles/crawl/vf3/red-cabin.webp', 'red', 'VEHICLE_INTERIOR'),
    asset('/vehicles/crawl/vf3/blue-cabin.webp', 'blue', 'VEHICLE_INTERIOR')],
    null, { vehicleId: 'vf3', colorId: 'red', view: 'interior' }).map(x => x.url),
    ['/vehicles/crawl/vf3/cabin.webp', '/vehicles/crawl/vf3/red-cabin.webp']);
});

test('real photos precede labeled AI illustrations, then respect gallery order', () => {
  const items = [
    { ...asset('/vehicles/crawl/vf3/concept.webp', 'red', 'VEHICLE_COLOR', { provenance: 'ai_concept' }), sort_order: 0 },
    { ...asset('/vehicles/crawl/vf3/rear.webp', 'red'), sort_order: 3 },
    { ...asset('/vehicles/crawl/vf3/front.webp', 'red'), sort_order: 1 },
  ];
  const result = galleryFrames(items, null, { vehicleId: 'vf3', colorId: 'red', view: 'exterior' });
  assert.deepEqual(result.map(x => x.url), ['/vehicles/crawl/vf3/front.webp', '/vehicles/crawl/vf3/rear.webp', '/vehicles/crawl/vf3/concept.webp']);
  assert.equal(result[2].illustrative, true);
});

test('missing API media uses registry fallback for the same paint, with API photos taking precedence', () => {
  const local = [asset('/vehicles/crawl/vf3/local-red.webp', 'red'), asset('/vehicles/crawl/vf3/white.webp', 'white')];
  const options = { vehicleId: 'vf3', colorId: 'red', view: 'exterior', fallbackAssets: local };
  assert.deepEqual(galleryFrames([], null, options).map(x => x.url), ['/vehicles/crawl/vf3/local-red.webp']);
  assert.deepEqual(galleryFrames([asset('/vehicles/crawl/vf3/admin-red.webp', 'red')], null, options).map(x => x.url),
    ['/vehicles/crawl/vf3/admin-red.webp']);
});
