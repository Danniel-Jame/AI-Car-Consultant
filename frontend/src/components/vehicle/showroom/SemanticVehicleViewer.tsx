/**
 * SemanticVehicleViewer — REAL IMAGE + SVG SEMANTIC REGIONS (Tier 1).
 *
 * This is NOT 3D. It overlays authored SVG semantic regions on the real
 * vehicle photograph. Regions map to canonical part_id → Part API →
 * Vehicle Intelligence.
 *
 * Architecture:
 *   <Image /> + <SVG overlay /> in shared responsive container
 *   viewBox matches image aspect ratio → perfect alignment at all sizes
 *
 * Interaction:
 *   hover/focus → subtle highlight
 *   click/tap   → select part_id → existing vehicleExperienceStore
 *   keyboard    → Tab/Enter/Space navigation, visible focus ring
 *
 * Multi-view support:
 *   Accepts semanticView prop to load different semantic maps (exterior, interior, etc.)
 *   Provides lightweight view selector when multiple views are available
 *
 * Premium features (Phase 3):
 *   - Refined hover/focus/selected states (120-220ms transitions)
 *   - Selected part indicator label
 *   - Part navigator chips
 *   - Cross-view navigation
 *   - Improved preloading
 */
import { useEffect, useMemo, useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useAsync } from 'react-use';
import { motion, AnimatePresence } from 'framer-motion';
import { getVehicleParts, type VehicleParts } from '../../../api/catalogApi';
import { useVehicleExperience } from '../../../store/vehicleExperienceStore';
import { emitShowroomEvent } from '../../../lib/showroomEvents';
import { VehiclePartPanel } from './VehiclePartPanel';
import { fadeUp } from '../../../lib/motion';
import type { ShowroomView } from '../../../lib/showroomManifest';
import './showroom.css';

interface SemanticRegion {
  part_id: string;
  type: 'path' | 'polygon' | 'ellipse' | 'rect';
  d?: string;
  points?: string;
  cx?: number;
  cy?: number;
  rx?: number;
  ry?: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  label: string;
  hitTarget?: {
    type: 'ellipse' | 'rect';
    cx?: number;
    cy?: number;
    rx?: number;
    ry?: number;
    x?: number;
    y?: number;
    width?: number;
    height?: number;
  };
}

interface SemanticMap {
  schema_version: string;
  vehicle_id: string;
  view: string;
  image: string;
  viewBox: string;
  regions: SemanticRegion[];
  suggested_questions?: Record<string, string>;
}

interface SemanticViewConfig {
  id: string;
  label: string;
  type: 'exterior' | 'interior';
  semanticMapFile: string;
}

interface Props {
  vehicleId: string;
  vehicleName: string;
  variantId: string;
  variantName: string;
  view: ShowroomView;
  /** Semantic view to display (e.g., 'exterior', 'interior') */
  semanticView: string;
  /** Available semantic views for this vehicle */
  availableSemanticViews: SemanticViewConfig[];
  /** Callback when semantic view changes */
  onSemanticViewChange?: (viewId: string) => void;
}

const REGION_COLOR = '#0a55e6';
const REGION_HOVER_FOCUS_OPACITY = 0.14;
const REGION_SELECTED_OPACITY = 0.25;
const REGION_STROKE_WIDTH = 1.5;
const TRANSITION_MS = 180;
const VIEW_TRANSITION_MS = 200;

function parseViewBox(viewBox: string): { width: number; height: number } {
  const parts = viewBox.trim().split(/\s+/).map(Number);
  return { width: parts[2] ?? 1600, height: parts[3] ?? 900 };
}

function createHitTargetPath(region: SemanticRegion): string {
  const ht = region.hitTarget;
  if (!ht) return region.d ?? '';
  if (ht.type === 'ellipse' && ht.cx != null && ht.cy != null && ht.rx != null && ht.ry != null) {
    const { cx, cy, rx, ry } = ht;
    return `M${cx - rx},${cy} A${rx},${ry} 0 1,0 ${cx + rx},${cy} A${rx},${ry} 0 1,0 ${cx - rx},${cy} Z`;
  }
  if (ht.type === 'rect' && ht.x != null && ht.y != null && ht.width != null && ht.height != null) {
    const { x, y, width, height } = ht;
    const rx = 8;
    return `M${x + rx},${y} L${x + width - rx},${y} Q${x + width},${y} ${x + width},${y + rx} L${x + width},${y + height - rx} Q${x + width},${y + height} ${x + width - rx},${y + height} L${x + rx},${y + height} Q${x},${y + height} ${x},${y + height - rx} L${x},${y + rx} Q${x},${y} ${x + rx},${y} Z`;
  }
  return region.d ?? '';
}

function getSemanticMapFile(vehicleId: string, semanticView: string): string {
  return `/data/showroom/${encodeURIComponent(vehicleId)}.${semanticView}.semantic.json`;
}

function getImageFile(vehicleId: string, semanticView: string): string {
  return `/vehicles/crawl/${vehicleId}/${vehicleId}_${semanticView}.webp`;
}

export function SemanticVehicleViewer({
  vehicleId,
  vehicleName,
  variantId,
  variantName,
  view,
  semanticView,
  availableSemanticViews,
  onSemanticViewChange,
}: Props) {
  const { t } = useTranslation();
  const selectedPartId = useVehicleExperience((s) => s.selectedPartId);
  const selectPart = useVehicleExperience((s) => s.selectPart);
  const [focusedRegionId, setFocusedRegionId] = useState<string | null>(null);
  const [keyboardIndex, setKeyboardIndex] = useState<number>(-1);
  const [currentViewKey, setCurrentViewKey] = useState<string>(semanticView);
  const [previousViewKey, setPreviousViewKey] = useState<string | null>(null);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [otherViewPreloaded, setOtherViewPreloaded] = useState<Set<string>>(new Set());
  const imageLoadRef = useRef<HTMLImageElement | null>(null);

  // Load the current semantic map
  const semanticMap = useAsync(
    async () => {
      const res = await fetch(getSemanticMapFile(vehicleId, currentViewKey));
      if (!res.ok) return null;
      return (await res.json()) as SemanticMap;
    },
    [vehicleId, currentViewKey]
  );

  // Preload other semantic map images
  useEffect(() => {
    for (const viewConfig of availableSemanticViews) {
      const viewId = viewConfig.id;
      if (viewId !== currentViewKey && !otherViewPreloaded.has(viewId)) {
        const img = new Image();
        img.src = getImageFile(vehicleId, viewId);
        img.onload = () => {
          setOtherViewPreloaded(prev => new Set(prev).add(viewId));
        };
      }
    }
  }, [vehicleId, currentViewKey, availableSemanticViews, otherViewPreloaded]);

  const parts = useAsync(() => getVehicleParts(vehicleId, variantId), [vehicleId, variantId]);

  const knownIds = useMemo(
    () => new Set((parts.value?.parts ?? []).map((p: VehicleParts['parts'][number]) => p.id)),
    [parts.value]
  );

  const map = semanticMap.value ?? null;
  const regions = useMemo(() => {
    if (!map) return [];
    return map.regions.filter((r) => knownIds.size === 0 || knownIds.has(r.part_id));
  }, [map, knownIds]);

  const partName = (id: string) =>
    parts.value?.parts.find((p: VehicleParts['parts'][number]) => p.id === id)?.name ?? id;

  const image = map?.image ?? null;
  const viewBox = map?.viewBox ?? '0 0 1600 900';
  const vb = parseViewBox(viewBox);
  const suggested: Record<string, string> = map?.suggested_questions ?? {};

  // Get the current view config for experience mode
  const currentViewConfig = availableSemanticViews.find(v => v.id === currentViewKey);
  const experienceMode = currentViewConfig?.type === 'interior' ? 'interior' : 'explore';

  // Build part → view lookup for cross-view navigation
  const partToViewMap = useMemo(() => {
    const map = new Map<string, string>();
    // Hardcoded for VF7 based on semantic map regions
    if (vehicleId === 'vf7') {
      const exteriorParts = ['front_headlight', 'front_wheel', 'rear_wheel', 'front_door', 'rear_light', 'side_mirror', 'roof', 'charging_port'];
      const interiorParts = ['steering_wheel', 'center_display', 'climate_control', 'center_console', 'driver_seat'];
      for (const pid of exteriorParts) map.set(pid, 'exterior');
      for (const pid of interiorParts) map.set(pid, 'interior');
    }
    return map;
  }, [vehicleId]);

  // Reset selection when view changes if the selected part is not in the new view
  useEffect(() => {
    if (previousViewKey !== null && previousViewKey !== currentViewKey) {
      const partExistsInNewView = regions.some(r => r.part_id === selectedPartId);
      if (!partExistsInNewView) {
        selectPart(null);
      }
      // Emit view change event
      emitShowroomEvent('vehicle_view_change', {
        vehicle_id: vehicleId,
        variant_id: variantId,
        experience_mode: experienceMode,
        metadata: {
          from_view: previousViewKey,
          to_view: currentViewKey,
        },
      });
      setPreviousViewKey(currentViewKey);
    } else if (previousViewKey === null) {
      setPreviousViewKey(currentViewKey);
    }
  }, [currentViewKey, previousViewKey, regions, selectedPartId, vehicleId, variantId, selectPart, experienceMode]);

  // Reset selection when variant changes
  useEffect(() => {
    selectPart(null);
  }, [variantId, selectPart]);

  function select(rawId: string | null, interactionOrigin: 'svg_region' | 'part_navigator' = 'svg_region') {
    if (!rawId) {
      selectPart(null);
      return;
    }
    if (knownIds.size > 0 && !knownIds.has(rawId)) return;
    const part = parts.value?.parts.find((p: VehicleParts['parts'][number]) => p.id === rawId) ?? null;
    selectPart(rawId, part?.category ?? null);
    emitShowroomEvent('vehicle_part_click', {
      vehicle_id: vehicleId,
      variant_id: variantId,
      part_id: rawId,
      experience_mode: experienceMode,
      metadata: { interaction_origin: interactionOrigin },
    });
  }

  function handleKeyDown(e: React.KeyboardEvent, regionId: string) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      select(regionId);
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      setKeyboardIndex((prev) => (prev + 1) % regions.length);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      setKeyboardIndex((prev) => (prev - 1 + regions.length) % regions.length);
    } else if (e.key === 'Escape') {
      select(null);
      setKeyboardIndex(-1);
    }
  }

  function switchSemanticView(viewId: string) {
    if (viewId === currentViewKey || isTransitioning) return;
    
    // Check if selected part exists in target view
    const targetViewConfig = availableSemanticViews.find(v => v.id === viewId);
    if (targetViewConfig) {
      // We'll let the view change effect handle selection reconciliation
    }
    
    setIsTransitioning(true);
    setPreviousViewKey(currentViewKey);
    setCurrentViewKey(viewId);
    onSemanticViewChange?.(viewId);
    // Reset transition flag after animation
    setTimeout(() => setIsTransitioning(false), VIEW_TRANSITION_MS);
  }

  // Cross-view navigation: if user selects a part not in current view, switch to its view
  function handlePartSelection(partId: string) {
    const targetView = partToViewMap.get(partId);
    if (targetView && targetView !== currentViewKey) {
      // Switch view first, then select
      setPreviousViewKey(currentViewKey);
      setCurrentViewKey(targetView);
      onSemanticViewChange?.(targetView);
      // Selection will happen after view loads via the view change effect
      // We need to defer selection
      setTimeout(() => {
        select(partId, 'part_navigator');
      }, VIEW_TRANSITION_MS + 50);
    } else {
      select(partId, 'part_navigator');
    }
  }

  const orderedParts = useMemo(() => {
    const list = parts.value?.parts ?? [];
    const pinned = new Set(regions.map((r) => r.part_id));
    return [...list].sort((a, b) => Number(pinned.has(b.id)) - Number(pinned.has(a.id)));
  }, [parts.value, regions]);

  const showViewSelector = availableSemanticViews.length > 1;

  return (
    <motion.div
      className="sr-explore sr-semantic"
      variants={fadeUp}
      initial="hidden"
      animate="show"
      data-vehicle-id={vehicleId}
      data-variant-id={variantId}
      data-viewer-mode={view}
      data-semantic-view={currentViewKey}
    >
      <p className="sr-explore__hint">{t('showroom.exploreHint')}</p>

      {/* Semantic view selector */}
      {showViewSelector && (
        <div className="sr-semantic-view-selector" role="tablist" aria-label={t('showroom.semanticViewLabel')}>
          {availableSemanticViews.map((v) => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={currentViewKey === v.id}
              className={`v-pillbtn sr-semantic-view-tab${currentViewKey === v.id ? ' is-active' : ''}`}
              onClick={() => switchSemanticView(v.id)}
              disabled={isTransitioning}
            >
              {t(`showroom.semanticView.${v.id}`, { defaultValue: v.label })}
            </button>
          ))}
        </div>
      )}

      {/* Part Navigator - horizontal scroll chips */}
      {regions.length > 0 && (
        <div className="sr-part-navigator" role="group" aria-label={t('showroom.partNavigatorLabel')}>
          <span className="sr-part-navigator__label">{t('showroom.partNavigatorPrefix')}</span>
          <div className="sr-part-navigator__chips">
            {regions.map((region) => (
              <button
                key={region.part_id}
                type="button"
                className={`sr-part-navigator__chip${selectedPartId === region.part_id ? ' is-active' : ''}`}
                aria-pressed={selectedPartId === region.part_id}
                onClick={() => handlePartSelection(region.part_id)}
                onFocus={() => setKeyboardIndex(regions.findIndex((r) => r.part_id === region.part_id))}
                onBlur={() => setKeyboardIndex(-1)}
              >
                {region.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {image && (
        <AnimatePresence mode="wait">
          <motion.div
            key={currentViewKey}
            className="sr-stage"
            style={{ aspectRatio: `${vb.width} / ${vb.height}` }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: VIEW_TRANSITION_MS / 1000, ease: 'easeInOut' }}
          >
            <img
              ref={imageLoadRef}
              src={image}
              alt={vehicleName}
              className="sr-stage__img"
              loading="eager"
              fetchPriority="high"
              decoding="async"
            />

            <svg
              className="sr-semantic-svg"
              viewBox={viewBox}
              preserveAspectRatio="xMidYMid meet"
              aria-hidden="true"
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
            >
              {regions.map((region, regionIndex) => {
                const isSelected = selectedPartId === region.part_id;
                const isFocused = focusedRegionId === region.part_id || keyboardIndex === regionIndex;
                const isActive = isSelected || isFocused;
                const hitPath = createHitTargetPath(region);

                // Calculate centroid for selected part indicator
                const centroid = getRegionCentroid(region);

                return (
                  <g key={region.part_id}>
                    <path
                      d={hitPath}
                      className={`sr-semantic-hit${isSelected ? ' is-selected' : ''}`}
                      data-part-id={region.part_id}
                      style={{
                        fill: REGION_COLOR,
                        fillOpacity: isSelected ? REGION_SELECTED_OPACITY : isFocused ? REGION_HOVER_FOCUS_OPACITY : 0,
                        stroke: isActive ? REGION_COLOR : 'transparent',
                        strokeWidth: REGION_STROKE_WIDTH,
                        transition: `fill-opacity ${TRANSITION_MS}ms ease-out, stroke ${TRANSITION_MS}ms ease-out`,
                        pointerEvents: 'auto',
                        cursor: 'pointer',
                      }}
                      onMouseEnter={() => setFocusedRegionId(region.part_id)}
                      onMouseLeave={() => setFocusedRegionId(null)}
                      onClick={() => select(region.part_id)}
                      onFocus={() => { setFocusedRegionId(region.part_id); setKeyboardIndex(regionIndex); }}
                      onBlur={() => { setFocusedRegionId(null); setKeyboardIndex(-1); }}
                      onKeyDown={(e) => handleKeyDown(e, region.part_id)}
                      tabIndex={0}
                      role="button"
                      aria-label={partName(region.part_id)}
                      aria-pressed={isSelected}
                      aria-describedby={isSelected ? `${region.part_id}-desc` : undefined}
                    />
                    {region.d && (
                      <path
                        d={region.d}
                        className="sr-semantic-shape"
                        style={{
                          fill: 'transparent',
                          stroke: isSelected ? REGION_COLOR : 'transparent',
                          strokeWidth: isSelected ? 2 : 0,
                          transition: `stroke ${TRANSITION_MS}ms ease-out`,
                          pointerEvents: 'none',
                        }}
                      />
                    )}
                    {/* Selected part indicator label */}
                    {isSelected && centroid && (
                      <text
                        x={centroid.x}
                        y={centroid.y}
                        className="sr-selected-label"
                        textAnchor="middle"
                        dominantBaseline="middle"
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          fill: REGION_COLOR,
                          pointerEvents: 'none',
                          textShadow: '0 0 4px rgba(255,255,255,0.9), 0 0 8px rgba(255,255,255,0.7)',
                        }}
                      >
                        {region.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </motion.div>
        </AnimatePresence>
      )}

      <div className="sr-parts" role="group" aria-label={t('showroom.partListLabel')}>
        {parts.loading && <span className="sr-parts__muted">{t('showroom.loadingParts')}</span>}
        {orderedParts.map((p: VehicleParts['parts'][number]) => (
          <button
            key={p.id}
            type="button"
            className={`v-pillbtn${selectedPartId === p.id ? ' is-active' : ''}`}
            aria-pressed={selectedPartId === p.id}
            onClick={() => handlePartSelection(p.id)}
            onFocus={() => setKeyboardIndex(regions.findIndex((r) => r.part_id === p.id))}
            onBlur={() => setKeyboardIndex(-1)}
          >
            {p.name}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {selectedPartId && (
          <motion.div
            key={selectedPartId}
            className="sr-panel-wrapper"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
          >
            <VehiclePartPanel
              vehicleId={vehicleId}
              vehicleName={vehicleName}
              variantId={variantId}
              variantName={variantName}
              partId={selectedPartId}
              suggestedQuestion={suggested[selectedPartId]}
              experienceMode={experienceMode}
              onClose={() => selectPart(null)}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function getRegionCentroid(region: SemanticRegion): { x: number; y: number } | null {
  if (region.type === 'ellipse' && region.cx != null && region.cy != null) {
    return { x: region.cx, y: region.cy - region.ry! - 20 };
  }
  if (region.type === 'rect' && region.x != null && region.y != null) {
    return { x: region.x + (region.width ?? 0) / 2, y: region.y - 20 };
  }
  if (region.hitTarget) {
    if (region.hitTarget.type === 'ellipse' && region.hitTarget.cx != null && region.hitTarget.cy != null) {
      return { x: region.hitTarget.cx, y: region.hitTarget.cy - (region.hitTarget.ry ?? 20) - 20 };
    }
    if (region.hitTarget.type === 'rect' && region.hitTarget.x != null && region.hitTarget.y != null) {
      return { x: region.hitTarget.x + (region.hitTarget.width ?? 0) / 2, y: region.hitTarget.y - 20 };
    }
  }
  return null;
}