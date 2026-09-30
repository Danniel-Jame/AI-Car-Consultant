/**
 * Catalog — inventory reference language: editorial header, left filter
 * rail (~20%), quick tabs, 2-column chromeless vehicle entries.
 * All filter state is backend-backed with URL sync.
 */
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
import { fadeUp } from '../lib/motion';
import './Catalog.css';

export const Catalog = () => {
  const { toggleAiDrawer, updateUiContext, setStage } = useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const [vehicles, setVehicles] = useState<VehicleSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bounds, setBounds] = useState<FilterOptions | null>(null);
  const [filters, setFilters] = useState<CatalogFilters>(() => ({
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
        setError('Không thể tải danh sách xe. Vui lòng thử lại.');
        setVehicles([]);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [filters]);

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
        title="Đã xảy ra lỗi"
        description={error}
        action={<Button variant="primary" onClick={() => applyFilters({})}>Thử lại</Button>}
      />
    );
  }

  const firstLoad = loading && vehicles.length === 0;

  const chips: Array<{ key: string; label: string; clear: () => void }> = [];
  if (filters.max_price !== undefined) {
    chips.push({ key: 'price', label: `≤ ${formatPriceVnd(filters.max_price)}`, clear: () => applyFilters({ ...filters, max_price: undefined }) });
  }
  if (filters.min_seats !== undefined) {
    chips.push({ key: 'seats', label: `≥ ${filters.min_seats} chỗ`, clear: () => applyFilters({ ...filters, min_seats: undefined }) });
  }
  if (filters.min_range_km !== undefined) {
    chips.push({ key: 'range', label: `≥ ${filters.min_range_km} km`, clear: () => applyFilters({ ...filters, min_range_km: undefined }) });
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
        <div>
          <p className="v-eyebrow">Danh mục xe điện</p>
          <h1 className="v-h1">
            Khám phá
            <br />
            dòng xe VinFast.
          </h1>
          <p className="v-lede">
            {vehicles.length} mẫu xe · dữ liệu catalog chính thức.
          </p>
        </div>
        <div className="inv__head-actions">
          <button
            type="button"
            className="v-pillbtn"
            onClick={toggleCompareMode}
            aria-pressed={compareMode}
          >
            {compareMode ? 'Hủy so sánh' : 'So sánh'}
          </button>
          <button type="button" className="v-btn" onClick={() => toggleAiDrawer(true)}>
            AI tư vấn
            <span className="v-btn__arrow" aria-hidden="true">✦</span>
          </button>
        </div>
      </header>

      <div className="inv__layout">
        {/* Left rail */}
        <aside className="inv__sidebar" aria-label="Bộ lọc danh mục">
          <div className="inv__sidebar-sticky">{sidebar}</div>
        </aside>

        {/* Inventory */}
        <div className="inv__main">
          <QuickTabs filters={filters} onChange={applyFilters} />
          {chips.length > 0 && (
            <ul className="ffilterbar__chips" aria-label="Bộ lọc đang dùng">
              {chips.map((c) => (
                <li key={c.key} className="ffilterbar__chip">
                  {c.label}
                  <button type="button" aria-label={`Bỏ bộ lọc ${c.label}`} onClick={c.clear}>×</button>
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
            Bộ lọc
          </button>

          {compareMode && (
            <motion.div
              className="inv__comparebar"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <span>
                <strong>Chế độ so sánh</strong> — chọn 2–3 phiên bản ({selectedForCompare.length})
              </span>
              <button
                type="button"
                className="v-btn"
                disabled={selectedForCompare.length < 2}
                onClick={goToCompare}
              >
                So sánh
                <span className="v-btn__arrow" aria-hidden="true">→</span>
              </button>
            </motion.div>
          )}

          {firstLoad ? (
            <div className="inv__loading">
              <Spinner size={40} label="Đang tải danh sách xe…" />
            </div>
          ) : vehicles.length === 0 ? (
            <EmptyState
              icon="🔍"
              title="Không có xe phù hợp"
              description="Thử nới bộ lọc hoặc hỏi AI để được hỗ trợ."
              action={
                <Button variant="secondary" onClick={clearFilters}>
                  Xóa bộ lọc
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
              aria-label="Bộ lọc danh mục"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="inv__sheet-grab" aria-hidden="true" />
              {sidebar}
              <button type="button" className="v-btn inv__sheet-done" onClick={() => setSheetOpen(false)}>
                Xem {vehicles.length} mẫu xe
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
