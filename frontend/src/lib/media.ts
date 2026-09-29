/**
 * Vehicle media adapter — grounded in repository data only.
 *
 * Order: backend experience assets (when seeded) → local mapped webp
 * (data/raw/vinfast/images, 1:1 by vehicle id via folder+manifest) →
 * neutral CSS placeholder. Never random internet or AI-generated imagery.
 */
import {
  UNKNOWN as UNKNOWN_LABEL,
  formatDistanceKm,
  formatPriceVnd,
  formatSeats as formatSeatsNew,
} from './format';

export const VEHICLE_IMAGES: Record<string, string> = {
  vf3: '/vehicles/vf3.webp',
  vf5: '/vehicles/vf5.webp',
  vf6: '/vehicles/vf6.webp',
  vf7: '/vehicles/vf7.webp',
  vf8: '/vehicles/vf8.webp',
  vf8_all_new: '/vehicles/vf8_all_new.webp',
  vf9: '/vehicles/vf9.webp',
};

/** Resolve the local image for a vehicle id, or null when unmapped. */
export function vehicleImageFor(vehicleId: string | null | undefined): string | null {
  if (!vehicleId) return null;
  return VEHICLE_IMAGES[vehicleId] ?? null;
}

/** Backend experience assets passthrough (absolute or relative URLs). */
export function primaryAssetUrl(assets: Array<{ url: string; is_primary?: boolean }> | undefined): string | null {
  if (!assets || assets.length === 0) return null;
  return assets.find((a) => a.is_primary)?.url ?? assets[0]?.url ?? null;
}

export function formatVND(value: number | null | undefined): string {
  return formatPriceVnd(value);
}

export function formatRange(value: number | null | undefined): string {
  return formatDistanceKm(value);
}

export function formatSeats(value: number | null | undefined): string {
  return formatSeatsNew(value);
}

/** Explicit missing-value rendering — never 0 or empty. */
export function unknown(value: string | number | null | undefined, suffix = ''): string {
  if (value === null || value === undefined || value === '') return UNKNOWN_LABEL;
  return `${value}${suffix}`;
}
