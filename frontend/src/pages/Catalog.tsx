/**
 * Catalog — inventory reference language: editorial header, left filter
 * rail (~20%), quick tabs, 2-column chromeless vehicle entries.
 * All filter state is backend-backed with URL sync.
 */
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'framer-motion';
import { useAppStore } from '../store/useAppStore';
import {
  getFilters,
  listVehicles,
  type CatalogFilters,
} from '../api/catalogApi';
import type { FilterOptions, VehicleSummary } from '../types/api';
import { Button } from '../components/ui/Button';
import { Spinner } from '../components/ui/Spinner';
import { EmptyState } from '../components/ui/EmptyState';
import { InventoryItem } from '../components/catalog/InventoryItem';
import { FilterSidebar } from '../components/catalog/FilterSidebar';
import { QuickTabs } from '../components/catalog/QuickTabs';
import { formatPriceVnd } from '../lib/format';
import { bodyTypeVi } from '../lib/catalogLabels';
import { fadeUp } from '../lib/motion';
import { HeroKpi } from '../components/home/HeroKpi';
import './Catalog.css';

export const Catalog = () => {
  const { t } = useTranslation();
  const { updateUiContext, setStage } = useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const [vehicles, setVehicles] = useState<VehicleSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bounds, setBounds] = useState<FilterOptions | null>(null);
  const [filters, setFilters] = useState<CatalogFilters>(() => ({
    body_type: searchParams.get('body_type') ?? undefined,
    max_price: searchParams.get('max_price') ? Number(searchParams.get('max_price')) : undefined,
    min_seats: searchParams.get('min_seats') ? Number(searchParams.get('min_seats')) : undefined,
    min_range_km: searchParams.get('min_range_km') ? Number(searchParams.get('min_range_km')) : undefined,
    feature: searchParams.get('feature') ?? undefined,
    sort: (searchParams.get('sort') as CatalogFilters['sort']) ?? undefined,
  }));
  const [compareMode, setCompareMode] = useState(false);
  const [selectedForCompare, setSelectedForCompare] = useState<string[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSheetOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sheetOpen]);

  useEffect(() => {
    updateUiContext({ page: 'catalog', vehicleId: null, variantId: null });
    setStage('explore');
  }, [updateUiContext, setStage]);

  useEffect(() => {
    let cancelled = false;
    getFilters()
      .then((b) => {
        if (!cancelled) setBounds(b);
      })
      .catch(() => {
        // bounds are progressive enhancement; filters still work
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await listVehicles({ page_size: 50, ...filters });
        setVehicles(data.items);
      } catch (err) {
        console.error('Failed to load catalog:', err);
        setError(t('catalog.loadError'));
        setVehicles([]);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [filters, t]);

  const applyFilters = (next: CatalogFilters) => {
    const clean = Object.fromEntries(
      Object.entries(next).filter(([, v]) => v !== undefined),
    ) as Record<string, string>;
    setSearchParams(clean, { replace: true });
    setFilters(next);
  };

  const clearFilters = () => applyFilters({});

  const toggleCompareMode = () => {
    setCompareMode((v) => !v);
    setSelectedForCompare([]);
  };

  // Compare works on variants (backend compare contract) — track the
  // first variant of each selected vehicle.
  const toggleVehicleForCompare = (firstVariantId: string) => {
    setSelectedForCompare((prev) =>
      prev.includes(firstVariantId)
        ? prev.filter((id) => id !== firstVariantId)
        : prev.length < 3
          ? [...prev, firstVariantId]
          : prev,
    );
  };

  const goToCompare = () => {
    if (selectedForCompare.length >= 2) {
      navigate(`/compare?ids=${selectedForCompare.join(',')}`);
    }
  };

  if (error) {
    return (
      <EmptyState
        icon="⚠️"
        title={t('catalog.errorTitle')}
        description={error}
        action={<Button variant="primary" onClick={() => applyFilters({})}>{t('common.retry')}</Button>}
      />
    );
  }

  const firstLoad = loading && vehicles.length === 0;

  // Body-type tabs follow real data: backend bounds first, otherwise the
  // body types present in the loaded vehicles (old backend / failed bounds).
  const bodyTypes =
    bounds?.body_types?.length
      ? bounds.body_types
      : Array.from(
          new Set(
            vehicles
              .map((v) => v.body_type)
              .filter((b): b is string => typeof b === 'string' && b.length > 0),
          ),
        ).sort();

  const chips: Array<{ key: string; label: string; clear: () => void }> = [];
  if (filters.body_type) {
    chips.push({ key: 'body', label: t(`bodyType.${filters.body_type}`, { defaultValue: bodyTypeVi(filters.body_type) }), clear: () => applyFilters({ ...filters, body_type: undefined }) });
  }
  if (filters.max_price !== undefined) {
    chips.push({ key: 'price', label: t('catalog.priceLe', { v: formatPriceVnd(filters.max_price) }), clear: () => applyFilters({ ...filters, max_price: undefined }) });
  }
  if (filters.min_seats !== undefined) {
    chips.push({ key: 'seats', label: t('catalog.seatsGe', { v: filters.min_seats }), clear: () => applyFilters({ ...filters, min_seats: undefined }) });
  }
  if (filters.min_range_km !== undefined) {
    chips.push({ key: 'range', label: t('catalog.rangeGe', { v: filters.min_range_km }), clear: () => applyFilters({ ...filters, min_range_km: undefined }) });
  }
  if (filters.feature) {
    const fname = bounds?.features.find((f) => f.code === filters.feature)?.name ?? filters.feature;
    chips.push({ key: 'feature', label: fname, clear: () => applyFilters({ ...filters, feature: undefined }) });
  }
  if (filters.sort && filters.sort !== 'name_asc') {
    chips.push({ key: 'sort', label: filters.sort, clear: () => applyFilters({ ...filters, sort: undefined }) });
  }
  const sidebar = (
    <FilterSidebar
      filters={filters}
      bounds={bounds}
      vehicles={vehicles.map((v) => ({ id: v.id, name: v.name }))}
      onChange={applyFilters}
      onClear={clearFilters}
    />
  );

  return (
    <div className="inv">
      {/* Editorial header */}
      <header className="inv__head">
        <div className="inv__head-copy">
          <p className="v-eyebrow">{t('catalog.eyebrow')}</p>
          <h1 className="v-h1">
            {t('catalog.titleA')}
            <br />
            {t('catalog.titleB')}
          </h1>
          <div className="inv__head-bottom">
            <p className="v-lede">{loading ? t('common.loading') : t('catalog.count', { n: vehicles.length })}</p>
            <a href="#catalog-inventory" className="v-btn">{t('home.explore')}<span className="v-btn__arrow" aria-hidden="true">→</span></a>
          </div>
        </div>
        <div className="inv__head-actions">
          <div className="inv__head-badges">
            <HeroKpi metric={loading ? '–' : vehicles.length} label={t('home.models')} />
            <HeroKpi metric="AI" label={t('home.aiConsult')} />
          </div>
          <button
            type="button"
            className="v-pillbtn"
            onClick={toggleCompareMode}
            aria-pressed={compareMode}
          >
            {compareMode ? t('catalog.cancelCompare') : t('catalog.compare')}
          </button>
        </div>
      </header>

      <div className="inv__layout" id="catalog-inventory">
        {/* Left rail */}
        <aside className="inv__sidebar" aria-label={t('catalog.filters')}>
          <div className="inv__sidebar-sticky">{sidebar}</div>
        </aside>

        {/* Inventory */}
        <div className="inv__main">
          <QuickTabs filters={filters} bodyTypes={bodyTypes} onChange={applyFilters} />
          {chips.length > 0 && (
            <ul className="ffilterbar__chips" aria-label={t('catalog.activeFilters')}>
              {chips.map((c) => (
                <li key={c.key} className="ffilterbar__chip">
                  {c.label}
                  <button type="button" aria-label={t('catalog.removeFilter', { v: c.label })} onClick={c.clear}>×</button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            className="inv__filterbtn"
            onClick={() => setSheetOpen(true)}
            aria-haspopup="dialog"
          >
            {t('catalog.filterBtn')}
          </button>

          {compareMode && (
            <motion.div
              className="inv__comparebar"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <span>
                <strong>{t('catalog.compareMode')}</strong> {t('catalog.compareHint', { n: selectedForCompare.length })}
              </span>
              <button
                type="button"
                className="v-btn"
                disabled={selectedForCompare.length < 2}
                onClick={goToCompare}
              >
                {t('catalog.compare')}
                <span className="v-btn__arrow" aria-hidden="true">→</span>
              </button>
            </motion.div>
          )}

          {firstLoad ? (
            <div className="inv__loading">
              <Spinner size={40} label={t('catalog.loading')} />
            </div>
          ) : vehicles.length === 0 ? (
            <EmptyState
              icon="🔍"
              title={t('catalog.empty')}
              description={t('catalog.emptyHint')}
              action={
                <Button variant="secondary" onClick={clearFilters}>
                  {t('catalog.clearFilters')}
                </Button>
              }
            />
          ) : (
            <motion.div
              className="inv__grid"
              initial="hidden"
              animate="show"
              variants={{ hidden: {}, show: {} }}
            >
              {vehicles.map((v) => {
                const prices = v.variants.map((x) => x.price_vnd);
                const seats = v.variants.map((x) => x.seat_count);
                const ranges = v.variants.map((x) => x.range_km).filter((r): r is number => r !== null);
                const firstVariant = v.variants[0]?.id ?? v.id;
                return (
                  <motion.div key={v.id} variants={fadeUp}>
                    <InventoryItem
                      vehicleId={v.id}
                      name={v.name}
                      variantCount={v.variants.length}
                      minPrice={Math.min(...prices)}
                      seats={Math.max(...seats)}
                      rangeKm={ranges.length > 0 ? Math.max(...ranges) : null}
                      compareMode={compareMode}
                      selected={selectedForCompare.includes(firstVariant)}
                      onToggleCompare={() => toggleVehicleForCompare(firstVariant)}
                    />
                  </motion.div>
                );
              })}
            </motion.div>
          )}
        </div>
      </div>

      {/* Mobile filter sheet */}
      <AnimatePresence>
        {sheetOpen && (
          <motion.div
            className="inv__sheet-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSheetOpen(false)}
          >
            <motion.div
              className="inv__sheet"
              role="dialog"
              aria-modal="true"
              aria-label={t('catalog.filters')}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="inv__sheet-grab" aria-hidden="true" />
              {sidebar}
              <button type="button" className="v-btn inv__sheet-done" onClick={() => setSheetOpen(false)}>
                {t('catalog.seeModels', { n: vehicles.length })}
                <span className="v-btn__arrow" aria-hidden="true">→</span>
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Catalog;
