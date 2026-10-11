import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';

test('zoom stays on the ray from the selected part and respects distance limits', async () => {
  const { zoomPosition } = await import('../src/components/vehicle/three/vehicle3DCamera.ts');
  const target = new Vector3(1, 2, 3);
  const position = new Vector3(1, 2, 8);
  assert.deepEqual(zoomPosition(position, target, 0.5, 2, 10).toArray(), [1, 2, 5.5]);
  assert.deepEqual(zoomPosition(position, target, 0.01, 2, 10).toArray(), [1, 2, 5]);
  assert.deepEqual(zoomPosition(position, target, 100, 2, 10).toArray(), [1, 2, 13]);
  assert.deepEqual(position.toArray(), [1, 2, 8], 'input is not mutated');
});
