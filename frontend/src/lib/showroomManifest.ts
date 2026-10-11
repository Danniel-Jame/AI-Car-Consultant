/**
 * Showroom manifest loader — semantic part mapping for the Interactive
 * AI Vehicle Showroom.
 *
 * The manifest maps interaction identity (hotspot anchors over existing
 * photographic imagery) to canonical part_id values. It embeds zero
 * technical facts; all specs/features resolve at runtime via the Part API
 * (`getVehicleParts`). Unknown part_ids are filtered, never fabricated.
 */

export interface ManifestHotspot {
  part_id: string;
  x: number;
  y: number;
}

/** Alias kept for component readability. */
export type ShowroomHotspot = ManifestHotspot;

export interface ManifestView {
  image: string;
  alt: string;
  hotspots: ManifestHotspot[];
}

export interface ShowroomManifest {
  schema_version: string;
  vehicle_id: string;
  model_version: string;
  model3d: { available: boolean; glb_path: string | null; license: string | null; notes?: string };
  views: { exterior: ManifestView; interior: ManifestView };
  suggested_questions: Record<string, string>;
}

export type ShowroomView = 'exterior' | 'interior';

const cache = new Map<string, ShowroomManifest>();

function isValidHotspot(h: unknown): h is ManifestHotspot {
  if (typeof h !== 'object' || h === null) return false;
  const o = h as Record<string, unknown>;
  return (
    typeof o.part_id === 'string' &&
    o.part_id.length > 0 &&
    typeof o.x === 'number' &&
    typeof o.y === 'number' &&
    o.x >= 0 &&
    o.x <= 1 &&
    o.y >= 0 &&
    o.y <= 1
  );
}

function sanitize(raw: unknown, vehicleId: string): ShowroomManifest | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const o = raw as Record<string, unknown>;
  if (o.vehicle_id !== vehicleId) return null;
  const views = o.views as Record<string, unknown> | undefined;
  if (!views || typeof views !== 'object') return null;
  const pick = (v: unknown): ManifestView | null => {
    if (typeof v !== 'object' || v === null) return null;
    const vv = v as Record<string, unknown>;
    if (typeof vv.image !== 'string') return null;
    const hotspots = Array.isArray(vv.hotspots) ? vv.hotspots.filter(isValidHotspot) : [];
    return { image: vv.image, alt: typeof vv.alt === 'string' ? vv.alt : '', hotspots };
  };
  const exterior = pick(views.exterior);
  const interior = pick(views.interior);
  if (!exterior || !interior) return null;
  return {
    schema_version: typeof o.schema_version === 'string' ? o.schema_version : 'unknown',
    vehicle_id: vehicleId,
    model_version: typeof o.model_version === 'string' ? o.model_version : 'unknown',
    model3d: { available: false, glb_path: null, license: null },
    views: { exterior, interior },
    suggested_questions:
      typeof o.suggested_questions === 'object' && o.suggested_questions !== null
        ? (o.suggested_questions as Record<string, string>)
        : {},
  };
}

/** Fetch + validate the manifest for a vehicle. Null = no explore overlay. */
export async function loadShowroomManifest(vehicleId: string): Promise<ShowroomManifest | null> {
  const hit = cache.get(vehicleId);
  if (hit) return hit;
  try {
    const res = await fetch(`/data/showroom/${encodeURIComponent(vehicleId)}.manifest.json`);
    if (!res.ok) return null;
    const manifest = sanitize(await res.json(), vehicleId);
    if (manifest) cache.set(vehicleId, manifest);
    return manifest;
  } catch {
    return null;
  }
}

/**
 * Resolve a raw interaction id to a canonical part_id.
 * Returns null for unknown ids — callers must do nothing (never guess).
 */
export function resolvePartId(rawId: string | null | undefined, knownIds: Set<string>): string | null {
  if (!rawId || !knownIds.has(rawId)) return null;
  return rawId;
}
