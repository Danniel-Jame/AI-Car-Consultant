import type { VariantAsset } from '../types/api';

export type GalleryFrame = { id: string; url: string; label: string; illustrative?: boolean };

/** Photos withdrawn from the showroom (broken cut-outs) even while the catalog still lists them. */
const RETIRED_MEDIA = new Set([
  '/vehicles/crawl/vf8/vf_8_the_he_moi_do_phoi_vang_studio_goc_ngang.webp',
]);

export function mediaBelongsToVehicle(url: string, vehicleId: string): boolean {
  if (RETIRED_MEDIA.has(url)) return false;
  const folder = url.match(/\/vehicles\/crawl\/([^/]+)\//)?.[1];
  return !folder || folder === vehicleId || folder === 'general';
}

export function galleryFrames(
  items: VariantAsset[],
  fallback: string | null,
  { vehicleId, colorId, view, fallbackAssets }: { vehicleId: string; colorId?: string; view: 'exterior' | 'interior'; fallbackAssets?: VariantAsset[] },
): GalleryFrame[] {
  const seen = new Set<string>();
  const eligible = items.filter(item => {
    if (item.metadata_json?.vehicle_id && item.metadata_json.vehicle_id !== vehicleId) return false;
    if (!mediaBelongsToVehicle(item.url, vehicleId)) return false;
    if (view === 'interior') return item.asset_type === 'VEHICLE_INTERIOR' && (!item.color_code || item.color_code === colorId);
    if (!['CATALOG_PRIMARY', 'VEHICLE_DETAIL_HERO', 'VEHICLE_EXTERIOR', 'VEHICLE_COLOR', 'LIFESTYLE'].includes(item.asset_type)) return false;
    return colorId ? item.color_code === colorId : !item.color_code;
  }).sort((a, b) => Number(a.metadata_json?.provenance === 'ai_concept') - Number(b.metadata_json?.provenance === 'ai_concept') || (a.sort_order ?? 999) - (b.sort_order ?? 999));
  const frames: GalleryFrame[] = eligible.filter((item) => {
    if (seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  }).map((item, index) => ({ id: item.id ?? `${item.url}-${index}`, url: item.url, label: item.metadata_json?.alt_text ?? `Ảnh ${index + 1}`, illustrative: item.metadata_json?.provenance === 'ai_concept' }));
  if (frames.length === 0 && fallbackAssets?.length) {
    return galleryFrames(fallbackAssets, fallback, { vehicleId, colorId, view });
  }
  // The caller supplies only the selected color's image, or a vehicle image
  // when no paint is selected. Never infer a paint from a filename.
  if (frames.length === 0 && fallback && mediaBelongsToVehicle(fallback, vehicleId)) {
    frames.push({ id: fallback, url: fallback, label: 'Ảnh xe', illustrative: false });
  }
  return frames;
}
