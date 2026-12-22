import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

test('spin wraps seamlessly in both directions and ignores invalid frame counts', async () => {
  const { wrapFrame, dragFrame } = await import('../src/components/vehicle/showroom/vf3Spin.ts');
  assert.equal(wrapFrame(-1, 36), 35);
  assert.equal(wrapFrame(36, 36), 0);
  assert.equal(wrapFrame(72, 36), 0);
  assert.equal(wrapFrame(5, 0), 0);
  assert.equal(dragFrame(35, -20, 720, 36), 0);
  assert.equal(dragFrame(0, 720, 720, 36), 0);
  assert.equal(dragFrame(4, 1, 720, 36), 4);
});

test('a failed or slow frame never replaces the last decoded image with a blank', async () => {
  const { nearestLoadedFrame } = await import('../src/components/vehicle/showroom/vf3Spin.ts');
  assert.equal(nearestLoadedFrame(35, new Set([0, 10]), 36), 0);
  assert.equal(nearestLoadedFrame(10, new Set([0, 10]), 36), 10);
  assert.equal(nearestLoadedFrame(12, new Set(), 36), null);
});

test('each shipped colour has 36 distinct, complete PNG angles with recorded provenance', () => {
  const root = new URL('../public/', import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL('data/showroom/vf3.spin.json', root), 'utf8'));
  assert.equal(manifest.colors.length, 6);
  for (const color of manifest.colors) {
    assert.equal(color.frames.length, 36);
    assert.equal(new Set(color.sha256).size, 36, `${color.id}: duplicate spin frames`);
    color.frames.forEach((path, i) => {
      const file = readFileSync(new URL(path.slice(1), root));
      assert.equal(file.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
      assert.equal(file.readUInt32BE(16) / file.readUInt32BE(20), 16 / 9);
      assert.equal(createHash('sha256').update(file).digest('hex'), color.sha256[i]);
      assert.match(color.sourceFrames[i], /^https:\/\/www\.vinfastthinhvuong\.vn\/upload\/product\//);
    });
  }
});
