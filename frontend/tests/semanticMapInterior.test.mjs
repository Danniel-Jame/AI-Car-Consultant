/**
 * VF7 Interior Semantic Vector Pilot — integrity test (node --test, no build step).
 *
 * Guards the safety invariants of the interior SVG semantic overlay:
 * - every region part_id exists in the canonical backend parts data
 * - all part_ids are applicable to VF7
 * - no technical facts embedded in semantic mapping
 * - region coordinates/path definitions are valid
 * - viewBox is defined and reasonable
 * - image asset exists
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = join(frontendRoot, '..');
const semanticMapPath = join(frontendRoot, 'public', 'data', 'showroom', 'vf7.interior.semantic.json');
const partsPath = join(repoRoot, 'data', 'processed', 'parts.json');

const semanticMap = JSON.parse(readFileSync(semanticMapPath, 'utf-8'));
const backendParts = JSON.parse(readFileSync(partsPath, 'utf-8'));
const backendIds = new Set(backendParts.parts.map((p) => p.part_id));
const vf7ApplicableIds = new Set(
  backendParts.parts
    .filter((p) => p.applicable_vehicles.includes('vf7'))
    .map((p) => p.part_id)
);

test('semantic map targets the VF7 pilot interior', () => {
  assert.equal(semanticMap.vehicle_id, 'vf7');
  assert.equal(typeof semanticMap.schema_version, 'string');
  assert.equal(semanticMap.view, 'interior_driver');
  assert.equal(typeof semanticMap.image, 'string');
  assert.ok(semanticMap.image.length > 0);
  assert.equal(typeof semanticMap.viewBox, 'string');
});

test('viewBox is valid and reasonable', () => {
  const parts = semanticMap.viewBox.trim().split(/\s+/).map(Number);
  assert.equal(parts.length, 4);
  assert.equal(parts[0], 0);
  assert.equal(parts[1], 0);
  assert.ok(parts[2] > 0 && parts[2] <= 5000, 'viewBox width out of range');
  assert.ok(parts[3] > 0 && parts[3] <= 5000, 'viewBox height out of range');
});

test('referenced image exists in public/', () => {
  const disk = join(frontendRoot, 'public', semanticMap.image);
  assert.ok(existsSync(disk), `missing image asset: ${semanticMap.image}`);
});

test('every region part_id is a canonical backend part (no fabrication)', () => {
  const seen = [];
  for (const region of semanticMap.regions) {
    assert.ok(backendIds.has(region.part_id), `unknown part_id in semantic map: ${region.part_id}`);
    seen.push(region.part_id);
  }
  assert.equal(new Set(seen).size, seen.length, 'duplicate region part_id');
});

test('every region part_id is applicable to VF7', () => {
  for (const region of semanticMap.regions) {
    assert.ok(vf7ApplicableIds.has(region.part_id), `part_id not applicable to VF7: ${region.part_id}`);
  }
});

test('semantic map embeds zero technical facts', () => {
  const raw = readFileSync(semanticMapPath, 'utf-8');
  // Allow part_id, schema, viewBox, view, image, label, type, d, points, cx, cy, rx, ry, x, y, width, height, hitTarget
  const sanitized = raw.replace(/part_id|schema|viewBox|view|image|label|type|d|points|cx|cy|rx|ry|x|y|width|height|hitTarget|ellipse|rect|path|polygon|region|regions|vehicle_id|notes|applicable|vehicles|feature|spec|description|category|display_name|customer_need|benefit|tag/gi, '');
  assert.ok(!/kwh|km|inch|vnd|₫|price|lumen|watt|volt|amp|newton|pascal|bar|psi|celsius|fahrenheit|mm|cm|meter|kilogram|horsepower|torque|acceleration|top.speed|range|capacity|efficiency|consumption|charging.time|wltp|epa|nedc/i.test(sanitized), 'semantic map must not embed spec values');
});

test('each region has valid geometry definition', () => {
  for (const region of semanticMap.regions) {
    assert.ok(['path', 'polygon', 'ellipse', 'rect'].includes(region.type), `invalid region type: ${region.type}`);
    if (region.type === 'path') {
      assert.ok(typeof region.d === 'string' && region.d.length > 0, `path region missing d attribute: ${region.part_id}`);
    }
    if (region.type === 'polygon') {
      assert.ok(typeof region.points === 'string' && region.points.length > 0, `polygon region missing points attribute: ${region.part_id}`);
    }
    if (region.type === 'ellipse') {
      assert.ok(typeof region.cx === 'number' && typeof region.cy === 'number' && typeof region.rx === 'number' && typeof region.ry === 'number', `ellipse region missing cx/cy/rx/ry: ${region.part_id}`);
    }
    if (region.type === 'rect') {
      assert.ok(typeof region.x === 'number' && typeof region.y === 'number' && typeof region.width === 'number' && typeof region.height === 'number', `rect region missing x/y/width/height: ${region.part_id}`);
    }
    assert.ok(typeof region.label === 'string' && region.label.length > 0, `region missing label: ${region.part_id}`);
  }
});

test('each region has a valid hitTarget for touch accessibility', () => {
  for (const region of semanticMap.regions) {
    assert.ok(region.hitTarget, `region missing hitTarget: ${region.part_id}`);
    const ht = region.hitTarget;
    assert.ok(['ellipse', 'rect'].includes(ht.type), `invalid hitTarget type: ${ht.type}`);
    if (ht.type === 'ellipse') {
      assert.ok(typeof ht.cx === 'number' && typeof ht.cy === 'number' && typeof ht.rx === 'number' && typeof ht.ry === 'number', `ellipse hitTarget missing cx/cy/rx/ry: ${region.part_id}`);
      assert.ok(ht.rx > 0 && ht.ry > 0, `ellipse hitTarget zero/negative radius: ${region.part_id}`);
    }
    if (ht.type === 'rect') {
      assert.ok(typeof ht.x === 'number' && typeof ht.y === 'number' && typeof ht.width === 'number' && typeof ht.height === 'number', `rect hitTarget missing x/y/width/height: ${region.part_id}`);
      assert.ok(ht.width > 0 && ht.height > 0, `rect hitTarget zero/negative size: ${region.part_id}`);
    }
  }
});

test('region count is within expected range (4-8)', () => {
  assert.ok(semanticMap.regions.length >= 4 && semanticMap.regions.length <= 8, `region count out of range: ${semanticMap.regions.length}`);
});

test('expected high-value interior parts are present', () => {
  const regionIds = new Set(semanticMap.regions.map((r) => r.part_id));
  const expected = ['steering_wheel', 'center_display', 'climate_control', 'center_console', 'driver_seat'];
  for (const id of expected) {
    assert.ok(regionIds.has(id), `expected high-value interior part missing: ${id}`);
  }
});

test('all interior regions are from interior category in parts.json', () => {
  const interiorCategoryIds = new Set(
    backendParts.parts
      .filter((p) => p.category === 'interior')
      .map((p) => p.part_id)
  );
  for (const region of semanticMap.regions) {
    assert.ok(interiorCategoryIds.has(region.part_id), `region part_id not in interior category: ${region.part_id}`);
  }
});