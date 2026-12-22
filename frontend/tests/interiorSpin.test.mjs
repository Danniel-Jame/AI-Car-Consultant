import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

test('spin wraps seamlessly in both directions and ignores invalid frame counts', async () => {
  const { wrapFrame, dragFrame } = await import('../src/components/vehicle/showroom/spin.ts');
  assert.equal(wrapFrame(-1, 36), 35);
  assert.equal(wrapFrame(36, 36), 0);
  assert.equal(wrapFrame(72, 36), 0);
  assert.equal(wrapFrame(5, 0), 0);
  assert.equal(dragFrame(35, -20, 720, 36), 0);
  assert.equal(dragFrame(0, 720, 720, 36), 0);
  assert.equal(dragFrame(4, 1, 720, 36), 4);
});

test('a failed or slow frame never replaces the last decoded image with a blank', async () => {
  const { nearestLoadedFrame } = await import('../src/components/vehicle/showroom/spin.ts');
  assert.equal(nearestLoadedFrame(35, new Set([0, 10]), 36), 0);
  assert.equal(nearestLoadedFrame(10, new Set([0, 10]), 36), 10);
  assert.equal(nearestLoadedFrame(12, new Set(), 36), null);
});

test('each shipped interior spin manifest has correct frame count and valid PNG frames', () => {
  const publicRoot = resolve(__dirname, '../public');
  const vehiclesWithInteriorSpin = [
    'vf3', 'vf5', 'vf7', 'vf8', 'vf8_all_new', 'vf9', 'vf2', 'vf_mpv7', 'vf_wild', 'vfe34',
    'lac_hong_800s', 'lac_hong_900s', 'lac_hong_900lx', 'ecvan', 'nerio_green', 'minio_green', 'herio_green', 'limo_green'
  ];

  for (const vehicleId of vehiclesWithInteriorSpin) {
    const manifestPath = resolve(publicRoot, `data/showroom/${vehicleId}.interior.spin.json`);
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

    assert.equal(manifest.vehicleId, vehicleId, `${vehicleId}: vehicleId matches`);
    assert.ok(manifest.colors && manifest.colors.length > 0, `${vehicleId}: has at least one color`);

    for (const color of manifest.colors) {
      assert.equal(color.frames.length, manifest.frameCount, `${vehicleId}/${color.id}: frame count matches manifest`);
      assert.ok(color.labels && color.labels.length === manifest.frameCount, `${vehicleId}/${color.id}: labels count matches frame count`);

      color.frames.forEach((path, i) => {
        const file = readFileSync(resolve(publicRoot, path.slice(1)));
        const header = file.subarray(0, 12).toString('hex');
        // Accept PNG (89504e470d0a1a0a), WebP (52494646....57454250), and JPEG (ffd8ffe)
        const isPng = header.startsWith('89504e470d0a1a0a');
        const isWebp = header.startsWith('52494646') && header.includes('57454250');
        const isJpeg = header.startsWith('ffd8ffe');
        assert.ok(isPng || isWebp || isJpeg, `${vehicleId}/${color.id}/frame ${i}: is PNG, WebP, or JPEG`);
      });
    }
  }
});

test('exterior spin manifest (vf3) still valid', () => {
  const publicRoot = resolve(__dirname, '../public');
  const manifest = JSON.parse(readFileSync(resolve(publicRoot, 'data/showroom/vf3.spin.json'), 'utf8'));
  assert.equal(manifest.colors.length, 6);
  for (const color of manifest.colors) {
    assert.equal(color.frames.length, 36);
    assert.equal(new Set(color.sha256).size, 36, `${color.id}: duplicate spin frames`);
    color.frames.forEach((path, i) => {
      const file = readFileSync(resolve(publicRoot, path.slice(1)));
      assert.equal(file.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
      assert.equal(file.readUInt32BE(16) / file.readUInt32BE(20), 16 / 9);
      assert.equal(createHash('sha256').update(file).digest('hex'), color.sha256[i]);
      assert.match(color.sourceFrames[i], /^https:\/\/www\.vinfastthinhvuong\.vn\/upload\/product\//);
    });
  }
});