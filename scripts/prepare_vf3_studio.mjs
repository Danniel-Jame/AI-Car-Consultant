/** Reproducible material derivative; never overwrites the acquired community model. */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Box3, Matrix4, Quaternion, Vector3 } from '../frontend/node_modules/three/build/three.module.js';

const input = fileURLToPath(new URL('../frontend/public/models/vf3/vf3-plus-demo.glb', import.meta.url));
const output = fileURLToPath(new URL('../frontend/public/models/vf3/vf3-studio.glb', import.meta.url));
const bytes = readFileSync(input);
if (bytes.readUInt32LE(0) !== 0x46546c67 || bytes.readUInt32LE(4) !== 2) throw new Error('Expected glTF 2 GLB');
const jsonLength = bytes.readUInt32LE(12);
const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString());
const bounds = new Box3();
const materialBounds = gltf.materials.map(() => new Box3());
function visit(index, parent = new Matrix4()) {
  const node = gltf.nodes[index];
  const local = node.matrix ? new Matrix4().fromArray(node.matrix) : new Matrix4().compose(
    new Vector3(...(node.translation ?? [0, 0, 0])),
    new Quaternion(...(node.rotation ?? [0, 0, 0, 1])),
    new Vector3(...(node.scale ?? [1, 1, 1])),
  );
  const world = parent.clone().multiply(local);
  for (const primitive of gltf.meshes[node.mesh]?.primitives ?? []) {
    const position = gltf.accessors[primitive.attributes.POSITION];
    // Mesh quantization uses normalized integer POSITION accessors.
    const divisor = position.normalized ? ({ 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[position.componentType] ?? 1) : 1;
    const min = new Vector3(...position.min).divideScalar(divisor);
    const max = new Vector3(...position.max).divideScalar(divisor);
    const primitiveBounds = new Box3(min, max).applyMatrix4(world);
    bounds.union(primitiveBounds);
    materialBounds[primitive.material].union(primitiveBounds);
  }
  for (const child of node.children ?? []) visit(child, world);
}
for (const root of gltf.scenes[gltf.scene ?? 0].nodes) visit(root);
const size = bounds.getSize(new Vector3());
const center = bounds.getCenter(new Vector3());
const scale = 3.19 / size.z;
const translation = [-center.x * scale, -bounds.min.y * scale, -center.z * scale];
const rootIndex = gltf.nodes.length;
gltf.nodes.push({ name: 'VF3_LengthCalibrated_Prototype', children: gltf.scenes[gltf.scene ?? 0].nodes, scale: [scale, scale, scale], translation });
gltf.scenes[gltf.scene ?? 0].nodes = [rootIndex];

for (const material of gltf.materials) {
  const pbr = material.pbrMetallicRoughness ??= {};
  if (material.name === 'Blue_Car_Paint.001') {
    pbr.baseColorFactor = [0.72, 0.75, 0.77, 1];
    pbr.metallicFactor = 0.3; pbr.roughnessFactor = 0.26;
    material.extensions = { KHR_materials_clearcoat: { clearcoatFactor: 0.8, clearcoatRoughnessFactor: 0.16 } };
  } else if (material.name === 'Material.012') {
    // No interior is supplied. Use honest tinted opaque glazing, avoiding a
    // costly transmission pass revealing empty geometry inside the shell.
    pbr.baseColorFactor = [0.025, 0.04, 0.055, 1];
    pbr.metallicFactor = 0.25; pbr.roughnessFactor = 0.14;
    delete material.alphaMode; delete material.extensions;
  } else if (material.name.startsWith('Glass_Windows')) {
    // Bounds inspection identifies these misleadingly named meshes as lamp
    // covers (front z=1.2..1.36), not cabin windows. Keep the reflector visible.
    pbr.baseColorFactor = [0.8, 0.85, 0.9, 0.16];
    pbr.metallicFactor = 0; pbr.roughnessFactor = 0.12;
    material.alphaMode = 'BLEND'; delete material.extensions;
  } else if (['Material.010', 'Material.016'].includes(material.name)) {
    pbr.baseColorFactor = [0.009, 0.012, 0.016, 1];
    pbr.metallicFactor = 0.08; pbr.roughnessFactor = 0.46;
  } else if (material.name === 'Clean_chrome' || material.name === 'Disk') {
    pbr.metallicFactor = 0.85; pbr.roughnessFactor = 0.24;
  } else if (material.name === 'Material.014') {
    pbr.metallicFactor = 0.05; pbr.roughnessFactor = 0.22;
    material.emissiveFactor = [0.11, 0.001, 0.003];
  }
}
gltf.extensionsUsed = [...new Set([...gltf.extensionsUsed.filter(x => x !== 'KHR_materials_transmission'), 'KHR_materials_clearcoat'])];
gltf.asset.extras.modifications = 'P-088 studio derivative: PBR paint, trim, tinted glazing, chrome and rear-light materials; uniform length calibration to 3.190m; grounded and centered. Geometry remains community-authored; width/height and OEM fidelity NOT validated. No interior or AR certification.';
const encoded = Buffer.from(JSON.stringify(gltf));
const padded = Buffer.alloc(Math.ceil(encoded.length / 4) * 4, 0x20); encoded.copy(padded);
const remainder = bytes.subarray(20 + jsonLength);
const header = Buffer.alloc(20);
header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4);
header.writeUInt32LE(20 + padded.length + remainder.length, 8);
header.writeUInt32LE(padded.length, 12); header.writeUInt32LE(0x4e4f534a, 16);
writeFileSync(output, Buffer.concat([header, padded, remainder]));
console.log(JSON.stringify({ output, bytes: 20 + padded.length + remainder.length, sourceBounds: size.toArray(), normalizedBounds: size.multiplyScalar(scale).toArray(), hotspotTransform: { scale, translation }, materialBounds: materialBounds.map((box, i) => ({ name: gltf.materials[i].name, min: box.min.toArray(), max: box.max.toArray() })), attribution: gltf.asset.extras }, null, 2));
