import { Vector3 } from 'three';

export function zoomPosition(position: Vector3, target: Vector3, factor: number, min: number, max: number) {
  const offset = position.clone().sub(target);
  const distance = Math.max(min, Math.min(max, offset.length() * factor));
  if (offset.lengthSq() === 0) offset.set(0, 0, 1);
  return offset.setLength(distance).add(target);
}
