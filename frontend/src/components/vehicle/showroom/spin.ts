export function wrapFrame(frame: number, count: number): number {
  return count > 0 ? ((Math.round(frame) % count) + count) % count : 0;
}

export function dragFrame(start: number, deltaX: number, width: number, count: number): number {
  return wrapFrame(start - Math.round(deltaX / Math.max(width, 1) * count), count);
}

export function nearestLoadedFrame(target: number, loaded: Set<number>, count: number): number | null {
  for (let distance = 0; distance < count; distance++) {
    for (const index of [wrapFrame(target + distance, count), wrapFrame(target - distance, count)]) {
      if (loaded.has(index)) return index;
    }
  }
  return null;
}

export interface SpinColor {
  id: string;
  name: string;
  frames: string[];
  sourceFrames?: string[];
  sha256?: string[];
  labels?: string[];
}

export interface SpinManifest {
  vehicleId: string;
  kind: 'image-sequence';
  frameCount: number;
  source: string;
  rights: string;
  variantNote: string;
  colors: SpinColor[];
}