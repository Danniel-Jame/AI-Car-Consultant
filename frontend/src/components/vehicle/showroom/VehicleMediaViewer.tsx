/**
 * VehicleMediaViewer — interaction boundary for vehicle media modes
 * (brief §§4, 11).
 *
 * Modes:
 *   IMAGE      — existing gallery, rendered by the caller untouched
 *   EXPLORE    — semantic hotspots (point anchors) over exterior imagery
 *   INTERIOR   — semantic hotspots over interior imagery
 *
 * A future `3D` mode mounts in the same slot via React.lazy without
 * touching IMAGE behavior.
 *
 * No three.js is bundled today because no licensed GLB exists
 * (see data/processed/3d_asset_registry.json) — installing a 3D
 * runtime with zero models would only inflate every page bundle.
 */
import { Suspense, lazy, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useAsync } from 'react-use';
import { loadShowroomManifest } from '../../../lib/showroomManifest';
import { emitShowroomEvent } from '../../../lib/showroomEvents';
import { Spinner } from '../../ui/Spinner';
import './showroom.css';

const ExploreViewer = lazy(() =>
  import('./ExploreViewer').then((m) => ({ default: m.ExploreViewer })),
);

export type MediaMode = 'image' | 'explore' | 'interior';

export interface SemanticViewConfig {
  id: string;
  label: string;
  type: 'exterior' | 'interior';
  semanticMapFile: string;
}

interface Props {
  vehicleId: string;
  variantId: string;
  hasInteriorAssets: boolean;
  mode: MediaMode;
  showModeTabs?: boolean;
  onModeChange: (mode: MediaMode) => void;
  /** IMAGE mode content — the existing gallery, rendered untouched. */
  children: ReactNode;
  exploreProps: {
    vehicleName: string;
    variantName: string;
  };
}

export function VehicleMediaViewer({
  vehicleId,
  variantId,
  hasInteriorAssets,
  mode,
  showModeTabs = true,
  onModeChange,
  children,
  exploreProps,
}: Props) {
  const { t } = useTranslation();
  const manifest = useAsync(() => loadShowroomManifest(vehicleId), [vehicleId]);

  const showInterior = hasInteriorAssets || manifest.value?.views.interior !== undefined;
  const showExplore = manifest.value !== undefined;

  function switchMode(next: MediaMode) {
    if (next === mode) return;
    onModeChange(next);
    if (next === 'explore') {
      emitShowroomEvent('vehicle_explore_open', {
        vehicle_id: vehicleId,
        variant_id: variantId,
        experience_mode: 'explore',
      });
    } else if (next === 'interior') {
      emitShowroomEvent('vehicle_interior_open', {
        vehicle_id: vehicleId,
        variant_id: variantId,
        experience_mode: 'interior',
      });
    } else {
      emitShowroomEvent('vehicle_explore_close', {
        vehicle_id: vehicleId,
        variant_id: variantId,
        experience_mode: 'image',
      });
    }
  }

  return (
    <div className="sr-viewer">
      {showModeTabs && <div className="sr-tabs" role="tablist" aria-label={t('showroom.modeLabel')}>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'image'}
          className={`v-pillbtn${mode === 'image' ? ' is-active' : ''}`}
          onClick={() => switchMode('image')}
        >
          {t('showroom.modeImage')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'explore'}
          className={`v-pillbtn${mode === 'explore' ? ' is-active' : ''}`}
          onClick={() => switchMode('explore')}
        >
          {t('showroom.modeExplore')}
        </button>
        {showInterior && (
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'interior'}
            className={`v-pillbtn${mode === 'interior' ? ' is-active' : ''}`}
            onClick={() => switchMode('interior')}
          >
            {t('showroom.modeInterior')}
          </button>
        )}
      </div>}

      {mode === 'image' && children}
      {mode !== 'image' && showExplore && (
        <Suspense fallback={<Spinner label={t('showroom.loadingParts')} />}>
          <ExploreViewer
            vehicleId={vehicleId}
            vehicleName={exploreProps.vehicleName}
            variantId={variantId}
            variantName={exploreProps.variantName}
            view={mode === 'interior' ? 'interior' : 'exterior'}
            fallbackImage={children}
          />
        </Suspense>
      )}
    </div>
  );
}
