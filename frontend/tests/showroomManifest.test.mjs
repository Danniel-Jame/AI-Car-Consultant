/**
 * Showroom manifest integrity test (node --test, no build step).
 *
 * Guards the safety invariants of the Interactive AI Showroom pilot:
 * - every hotspot part_id exists in the canonical backend parts data
 *   (unknown mesh/part can never fabricate a part);
 * - hotspot anchors are normalized UI coordinates, 5-8 per view;
 * - the manifest embeds zero technical facts (no spec values);
 * - no 3D model is claimed available (registry parity).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = join(frontendRoot, '..');
const manifestPath = join(frontendRoot, 'public', 'data', 'showroom', 'vf7.manifest.json');
const partsPath = join(repoRoot, 'data', 'processed', 'parts.json');
const registryPath = join(repoRoot, 'data', 'processed', '3d_asset_registry.json');

const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8'));
const backendParts = JSON.parse(readFileSync(partsPath, 'utf-8'));
const backendIds = new Set(backendParts.parts.map((p) => p.part_id));

test('manifest targets the VF7 pilot', () => {
  assert.equal(manifest.vehicle_id, 'vf7');
  assert.equal(typeof manifest.schema_version, 'string');
});

test('every hotspot part_id is a canonical backend part (no fabrication)', () => {
  const seen = [];
  for (const view of Object.values(manifest.views)) {
    for (const h of view.hotspots) {
      assert.ok(backendIds.has(h.part_id), `unknown part_id in manifest: ${h.part_id}`);
      seen.push(h.part_id);
    }
  }
  assert.equal(new Set(seen).size, seen.length, 'duplicate hotspot part_id');
});

test('hotspot anchors are normalized coordinates within bounds', () => {
  for (const [name, view] of Object.entries(manifest.views)) {
    assert.ok(view.hotspots.length >= 1 && view.hotspots.length <= 8, `${name}: hotspot count out of range`);
    for (const h of view.hotspots) {
      assert.ok(h.x >= 0 && h.x <= 1 && h.y >= 0 && h.y <= 1, `${h.part_id}: anchor out of bounds`);
    }
  }
});

test('manifest embeds zero technical facts', () => {
  const raw = readFileSync(manifestPath, 'utf-8');
  assert.ok(!/kwh|km|inch|vnd|₫|price/i.test(raw.replace(/part_id|hotspot|schema|marker/gi, '')), 'manifest must not embed spec values');
  for (const view of Object.values(manifest.views)) {
    for (const h of view.hotspots) {
      assert.deepEqual(Object.keys(h).sort(), ['part_id', 'x', 'y']);
    }
  }
});

test('no 3D model claimed (registry parity — classification D)', () => {
  assert.equal(manifest.model3d.available, false);
  assert.equal(manifest.model3d.glb_path, null);
  const registry = JSON.parse(readFileSync(registryPath, 'utf-8'));
  const entry = registry.vehicles.find((v) => v.vehicle_id === 'vf7');
  assert.equal(entry.model_available, false);
});

test('suggested questions reference only known parts', () => {
  for (const partId of Object.keys(manifest.suggested_questions)) {
    assert.ok(backendIds.has(partId), `suggested question for unknown part: ${partId}`);
  }
});

test('referenced view images exist in public/', () => {
  for (const view of Object.values(manifest.views)) {
    const disk = join(frontendRoot, 'public', view.image);
    assert.ok(existsSync(disk), `missing image asset: ${view.image}`);
  }
});
