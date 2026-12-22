// Spin manifest types for Mercedes-AMG 360° viewer
export interface SpinFrame {
  url: string;
  angle: number; // 0-360 degrees
}

export interface SpinColor {
  id: string;
  name: string;
  label: string;
  hex: string;
  finish: 'solid' | 'metallic' | 'matte';
  frames: string[]; // URLs for each frame (36 frames for 10° increments)
  poster: string; // Default poster image
}

export interface SpinManifest {
  vehicleId: string;
  vehicleName: string;
  modelCode: string;
  frameCount: number;
  angleStep: number;
  colors: SpinColor[];
  // Interior
  interior: {
    cabinImage: string;
    upholsteryImages: Record<string, string>; // upholsteryId -> image URL
  };
}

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