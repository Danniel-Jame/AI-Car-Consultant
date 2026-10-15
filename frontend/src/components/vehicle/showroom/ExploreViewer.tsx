/**
 * ExploreViewer — semantic hotspot exploration over existing vehicle
 * imagery (360-fallback architecture, brief §§40–41).
 *
 * Hotspot anchors come from the vehicle manifest (UI navigation aids,
 * not CAD projections). Every part is ALSO reachable through the text
 * list, so hotspots are never the only interaction path (§31).
 * Selection maps deterministically: hotspot/part button → part_id →
 * Part API. Unknown ids resolve to null and do nothing (§48).
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { useAsync } from 'react-use';
import { getVehicleParts, type VehicleParts } from '../../../api/catalogApi';
import { loadShowroomManifest, resolvePartId, type ShowroomHotspot, type ShowroomManifest, type ShowroomView } from '../../../lib/showroomManifest';
import { emitShowroomEvent } from '../../../lib/showroomEvents';
import { useVehicleExperience } from '../../../store/vehicleExperienceStore';
import { fadeUp } from '../../../lib/motion';
import { VehiclePartPanel } from './VehiclePartPanel';

interface Props {
  vehicleId: string;
  vehicleName: string;
  variantId: string;
  variantName: string;
  view: ShowroomView;
  fallbackImage?: ReactNode;
}

export function ExploreViewer({ vehicleId, vehicleName, variantId, variantName, view, fallbackImage }: Props) {
  const { t } = useTranslation();
  const [aspect, setAspect] = useState<string>('16 / 9');
  // Selection lives in the separate experience store — never in chat state.
  const selectedPartId = useVehicleExperience((s) => s.selectedPartId);
  const selectPart = useVehicleExperience((s) => s.selectPart);

  const manifest = useAsync(() => loadShowroomManifest(vehicleId), [vehicleId]);
  const parts = useAsync(() => getVehicleParts(vehicleId, variantId), [vehicleId, variantId]);

  const knownIds = useMemo(
    () => new Set((parts.value?.parts ?? []).map((p: VehicleParts['parts'][number]) => p.id)),
    [parts.value],
  );
  const manifestData: ShowroomManifest | null = manifest.value ?? null;
  const hotspots = useMemo(() => {
    if (!manifestData) return [];
    return manifestData.views[view].hotspots.filter((h: ShowroomHotspot) => knownIds.size === 0 || knownIds.has(h.part_id));
  }, [manifestData, view, knownIds]);

  const partName = (id: string) => parts.value?.parts.find((p: VehicleParts['parts'][number]) => p.id === id)?.name ?? id;
  const image = manifestData?.views[view].image ?? null;
  const imageAlt = manifestData?.views[view].alt ?? vehicleName;
  const suggested = manifestData?.suggested_questions ?? {};

  useEffect(() => {
    selectPart(null);
  }, [view, variantId, selectPart]);

  function select(rawId: string | null) {
    const resolved = resolvePartId(rawId, knownIds);
    // Unknown mesh/part: do nothing, never guess (§§15, 48).
    if (rawId !== null && resolved === null && knownIds.size > 0) return;
    const part = resolved ? parts.value?.parts.find((p: VehicleParts['parts'][number]) => p.id === resolved) : null;
    selectPart(resolved, part?.category ?? null);
    if (resolved) {
      emitShowroomEvent('vehicle_part_click', {
        vehicle_id: vehicleId,
        variant_id: variantId,
        part_id: resolved,
        experience_mode: view === 'interior' ? 'interior' : 'explore',
      });
    }
  }

  const orderedParts = useMemo(() => {
    const list = parts.value?.parts ?? [];
    const pinned = new Set(hotspots.map((h: ShowroomHotspot) => h.part_id));
    return [...list].sort((a, b) => Number(pinned.has(b.id)) - Number(pinned.has(a.id)));
  }, [parts.value, hotspots]);

  return (
    <motion.div
      className="sr-explore"
      variants={fadeUp}
      initial="hidden"
      animate="show"
      data-vehicle-id={vehicleId}
      data-variant-id={variantId}
      data-viewer-mode={view}
    >
      <p className="sr-explore__hint">{t('showroom.exploreHint')}</p>

      {!image && fallbackImage}

      {image && (
        <div className="sr-stage" style={{ aspectRatio: aspect }}>
          <img
            src={image}
            alt={imageAlt}
            className="sr-stage__img"
            decoding="async"
            onLoad={(e) => {
              const img = e.target as HTMLImageElement;
              if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                setAspect(`${img.naturalWidth} / ${img.naturalHeight}`);
              }
            }}
          />
          {hotspots.map((h: ShowroomHotspot) => (
            <button
              key={h.part_id}
              type="button"
              className={`sr-hot${selectedPartId === h.part_id ? ' is-active' : ''}`}
              style={{ left: `${h.x * 100}%`, top: `${h.y * 100}%` }}
              aria-label={partName(h.part_id)}
              aria-pressed={selectedPartId === h.part_id}
              onClick={() => select(h.part_id)}
            >
              <span aria-hidden="true" />
            </button>
          ))}
        </div>
      )}

      <div className="sr-parts" role="group" aria-label={t('showroom.partListLabel')}>
        {parts.loading && <span className="sr-parts__muted">{t('showroom.loadingParts')}</span>}
        {orderedParts.map((p: VehicleParts['parts'][number]) => (
          <button
            key={p.id}
            type="button"
            className={`v-pillbtn${selectedPartId === p.id ? ' is-active' : ''}`}
            aria-pressed={selectedPartId === p.id}
            onClick={() => select(selectedPartId === p.id ? null : p.id)}
          >
            {p.name}
          </button>
        ))}
      </div>

      {selectedPartId && (
        <VehiclePartPanel
          vehicleId={vehicleId}
          vehicleName={vehicleName}
          variantId={variantId}
          variantName={variantName}
          partId={selectedPartId}
          suggestedQuestion={suggested[selectedPartId]}
          experienceMode={view === 'interior' ? 'interior' : 'explore'}
          onClose={() => selectPart(null)}
        />
      )}
    </motion.div>
  );
}
