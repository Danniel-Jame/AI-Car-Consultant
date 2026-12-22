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
  vf2: '/vehicles/crawl/vf2/vf2_showroom_hero.webp',
  vf3: '/vehicles/crawl/vf3/vf3_showroom_hero.webp',
  vf5: '/vehicles/crawl/vf5/vf5_showroom_hero.webp',
  vf6: '/vehicles/crawl/vf6/vf6_showroom_hero.webp',
  vf7: '/vehicles/crawl/vf7/vf7_showroom_hero.webp',
  vf8: '/vehicles/crawl/vf8/vf8_showroom_hero.webp',
  vf8_all_new: '/vehicles/crawl/vf8_all_new/vf8_all_new_showroom_hero.webp',
  vf9: '/vehicles/crawl/vf9/vf9_showroom_hero.webp',
  vf_mpv7: '/vehicles/crawl/vf_mpv7/vf_mpv7_showroom_hero.webp',
  vf_wild: '/vehicles/crawl/vf_wild/vf_wild_showroom_hero.webp',
  vfe34: '/vehicles/crawl/vfe34/vfe34_catalog_hero.webp',
  // Lạc Hồng has no priced variant (no backend primary image): the local
  // fallback must be the model itself, never the shared dark showroom shot.
  lac_hong_900lx: '/vehicles/crawl/lac_hong_900lx/lac_hong_900lx_official_hero.webp',
  lac_hong_800s: '/vehicles/crawl/lac_hong_800s/lac_hong_800s_xanh_navy_goc_truoc.webp',
  lac_hong_900s: '/vehicles/crawl/lac_hong_900s/lac_hong_900s_vang_champagne_goc_truoc.webp',
  // Green line + EC Van use the product-page gallery image as their local
  // fallback; the normalized catalog owns the backend primary image as well.
  ecvan: '/vehicles/crawl/ecvan/ecvan_showroom_hero.webp',
  herio_green: '/vehicles/crawl/herio_green/herio_green_showroom_hero.webp',
  limo_green: '/vehicles/crawl/limo_green/limo_green_showroom_hero.webp',
  minio_green: '/vehicles/crawl/minio_green/minio_green_showroom_hero.webp',
  nerio_green: '/vehicles/crawl/nerio_green/nerio_green_showroom_hero.webp',
  lux_a: '/vehicles/crawl/lux_a/Lux_A_compare.webp',
  lux_sa: '/vehicles/crawl/lux_sa/Lux_SA_compare.webp',
  vinbus: '/vehicles/crawl/vinbus/vinbus_official_hero.webp',
};

/**
 * Catalog card art: each model in its signature paint, as the maker's own
 * model menu does. Official configurator cut-outs share one 3/4 front angle;
 * Lạc Hồng uses its launch paint photography. Unmapped models fall back to
 * the backend primary image.
 */
const CONFIG = (vehicleId: string, code: string) => `/vehicles/crawl/${vehicleId}/configurator-${code}.webp`;
export const CATALOG_SIGNATURE_IMAGES: Record<string, string> = {
  minio_green: CONFIG('minio_green', '182k'),
  vf2: CONFIG('vf2', 'ce1w'),
  ecvan: CONFIG('ecvan', 'ce1w'),
  vf3: CONFIG('vf3', '181u'),
  herio_green: CONFIG('herio_green', 'ce2q'),
  vf5: CONFIG('vf5', '181y'),
  nerio_green: '/vehicles/crawl/nerio_green/nerio_green_showroom_hero.webp',
  vf6: CONFIG('vf6', 'ce2q'),
  limo_green: CONFIG('limo_green', 'ce2q'),
  vf7: CONFIG('vf7', 'ce1w'),
  vf8: CONFIG('vf8', 'ce22'),
  vf8_all_new: CONFIG('vf8_all_new', '112q'),
  vf9: CONFIG('vf9', 'ce1m'),
  vf_mpv7: CONFIG('vf_mpv7', 'ce2j'),
  vf_wild: CONFIG('vf_wild', 'ce2q'),
  lac_hong_800s: '/vehicles/crawl/lac_hong_800s/lac_hong_800s_xanh_navy_goc_truoc.webp',
  lac_hong_900s: '/vehicles/crawl/lac_hong_900s/lac_hong_900s_vang_champagne_goc_truoc.webp',
  lac_hong_900lx: '/vehicles/crawl/lac_hong_900lx/lac_hong_900lx_official_hero.webp',
};

/** Signature-paint card image for catalog surfaces, else the given fallback. */
export function catalogImageFor(vehicleId: string, fallback?: string | null): string | null {
  return CATALOG_SIGNATURE_IMAGES[vehicleId] ?? fallback ?? vehicleImageFor(vehicleId);
}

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
