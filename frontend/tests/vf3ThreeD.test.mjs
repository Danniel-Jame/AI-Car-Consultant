import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const frontend = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(frontend, '..');
const manifestFile = join(frontend, 'public/data/showroom/vf3.3d.json');

test('VF3 3D availability requires a real local GLB and source attribution', () => {
  const config = JSON.parse(readFileSync(manifestFile, 'utf8'));
  const registry = JSON.parse(readFileSync(join(repo, 'data/processed/3d_asset_registry.json'), 'utf8'));
  const vf3 = registry.vehicles.find((vehicle) => vehicle.vehicle_id === 'vf3');
  assert.equal(config.vehicle_id, 'vf3');
  assert.equal(config.available, vf3.model_available);
  assert.ok(existsSync(join(frontend, 'public', config.poster)));
  if (!config.available) {
    assert.equal(config.model_url, null);
    assert.deepEqual(config.hotspots, []);
    return;
  }
  assert.match(config.model_url, /^\/models\/vf3\/[\w-]+\.glb$/);
  const modelFile = join(frontend, 'public', config.model_url);
  assert.ok(existsSync(modelFile), 'enabled model must exist');
  assert.ok(statSync(modelFile).size > 100_000, 'enabled model must contain real geometry');
  assert.ok(config.source_url && config.author && config.license);
  assert.ok(config.hotspots.length >= 5 && config.hotspots.length <= 8);
});

test('VF3 3D hotspots only reference canonical applicable parts and contain no facts', () => {
  const config = JSON.parse(readFileSync(manifestFile, 'utf8'));
  const parts = JSON.parse(readFileSync(join(repo, 'data/processed/parts.json'), 'utf8'));
  const applicable = new Set(parts.parts.filter((part) => part.vehicle_ids?.includes('vf3') || part.applicable_models?.includes('vf3')).map((part) => part.part_id));
  const canonical = new Set(parts.parts.map((part) => part.part_id));
  for (const marker of config.hotspots) {
    assert.ok(canonical.has(marker.part_id), `unknown part: ${marker.part_id}`);
    if (applicable.size) assert.ok(applicable.has(marker.part_id), `not applicable to VF3: ${marker.part_id}`);
    assert.deepEqual(Object.keys(marker).sort(), ['part_id', 'position']);
    assert.equal(marker.position.length, 3);
    assert.ok(marker.position.every(Number.isFinite));
  }
});
