import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, Vector3, Raycaster } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const manifest = JSON.parse(readFileSync(new URL('../public/data/showroom/vf3.3d.json', import.meta.url)));
const buffer = readFileSync(new URL(`../public${manifest.model_url}`, import.meta.url));
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// Geometry-only proof in Node: omit image decoding, preserve actual compressed
// accessors, indices, node transforms and material assignments.
loader.register(parser => ({ name: 'GEOMETRY_ONLY', beforeRoot() {
  for (const material of parser.json.materials) {
    delete material.normalTexture; delete material.occlusionTexture; delete material.emissiveTexture;
    delete material.pbrMetallicRoughness?.baseColorTexture;
    delete material.pbrMetallicRoughness?.metallicRoughnessTexture;
  }
} }));
const { scene } = await loader.parseAsync(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength), '');
scene.updateMatrixWorld(true);

test('studio GLB decodes, is grounded, and calibrates only the claimed length', () => {
  const box = new Box3().setFromObject(scene);
  assert.ok(Math.abs(box.getSize(new Vector3()).z - 3.19) < 0.001);
  assert.ok(Math.abs(box.min.y) < 0.001);
  assert.ok(Math.abs(box.getCenter(new Vector3()).x) < 0.001);
});

test('every 3D marker stays within 6 cm of decoded geometry in its viewing direction', () => {
  for (const marker of manifest.hotspots) {
    const direction = marker.part_id === 'rear_light' ? [0, 0, 1]
      : ['front_headlight', 'windshield'].includes(marker.part_id) ? [0, 0, -1] : [-1, 0, 0];
    const hit = new Raycaster(new Vector3(...marker.position), new Vector3(...direction), 0, .06).intersectObject(scene, true)[0];
    assert.ok(hit, `${marker.part_id} floats away from the model; re-author its surface anchor`);
  }
});
