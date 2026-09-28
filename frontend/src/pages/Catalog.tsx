/**
 * Catalog — Premium Vehicle Browser
 * Refactored: uses VehicleCard primitive, PageHead, Button, Pill,
 * EmptyState. Zero business-logic changes.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAppStore } from '../store/useAppStore';
import {
  fetchCatalog,
  fetchFilteredCatalog,
  formatPrice as fmt,
  type Vehicle,
  type CatalogFilters,
} from '../services/catalogApi';
import { PageHead } from '../components/layout/PageHead';
import { Button } from '../components/ui/Button';
import { Pill } from '../components/ui/Pill';
import { Card } from '../components/ui/Card';
import { Spinner } from '../components/ui/Spinner';
import { EmptyState } from '../components/ui/EmptyState';
import { VehicleCard } from '../components/features/VehicleCard';
import { fadeUp, staggerParent } from '../lib/motion';

const VEHICLE_ACCENTS: Record<string, string> = {
  vf3: '#4A90D9',
  vf5: '#2ECC71',
  vf6: '#3498DB',
  vf7: '#9B59B6',
  vf8: '#E74C3C',
  vf9: '#1ABC9C',
  e34: '#F39C12',
};

const resolveAccent = (id: string): string =>
  VEHICLE_ACCENTS[id] ?? 'var(--vf-blue-500)';

export const Catalog = () => {
  const { toggleAiDrawer, updateUiContext, setStage } = useAppStore();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<CatalogFilters>({});
  const [showFilters, setShowFilters] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [selectedForCompare, setSelectedForCompare] = useState<string[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    updateUiContext({ page: 'catalog', vehicleId: null, variantId: null });
    setStage('explore');
  }, [updateUiContext, setStage]);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const data =
          Object.keys(filters).length > 0
            ? await fetchFilteredCatalog(filters)
            : await fetchCatalog();
        setVehicles(data);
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

  const handleFilterChange = (newFilters: Partial<CatalogFilters>) => {
    setFilters((prev) => ({ ...prev, ...newFilters }));
  };

  const clearFilters = () => setFilters({});

  const toggleCompareMode = () => {
    setCompareMode((v) => !v);
    setSelectedForCompare([]);
  };

  const toggleVehicleForCompare = (vehicleId: string) => {
    setSelectedForCompare((prev) =>
      prev.includes(vehicleId)
        ? prev.filter((id) => id !== vehicleId)
        : prev.length < 3
          ? [...prev, vehicleId]
          : prev,
    );
  };

  const goToCompare = () => {
    if (selectedForCompare.length >= 2) {
      navigate(`/compare?ids=${selectedForCompare.join(',')}`);
    }
  };

  const activeFilterCount = useMemo(
    () =>
      Object.keys(filters).filter(
        (k) => filters[k as keyof CatalogFilters] !== undefined,
      ).length,
    [filters],
  );

  if (loading) {
    return (
      <div className="catalog-loading">
        <Spinner size={40} />
        <h2>Đang tải danh sách xe...</h2>
        <p>Vui lòng chờ trong giây lát</p>
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        icon="⚠️"
        title="Đã xảy ra lỗi"
        description={error}
        action={<Button variant="primary" onClick={() => setFilters({})}>Thử lại</Button>}
      />
    );
  }

  return (
    <div className="catalog">
      {/* Breadcrumbs */}
      <nav className="catalog__crumbs">
        <Link to="/">Trang chủ</Link>
        <span>/</span>
        <span className="catalog__crumbs-current">Danh mục xe</span>
      </nav>

      {/* Header */}
      <PageHead
        eyebrow={`${vehicles.length} dòng xe điện`}
        title="Danh sách xe VinFast"
        subtitle="Khám phá bộ sưu tập xe điện VinFast với công nghệ tiên tiến"
        actions={
          <>
            <Button
              variant={compareMode ? 'primary' : 'secondary'}
              onClick={toggleCompareMode}
              leadingIcon={<span>⚖</span>}
            >
              {compareMode ? 'Hủy so sánh' : 'So sánh'}
            </Button>
            <Button
              variant="secondary"
              onClick={() => setShowFilters((v) => !v)}
              leadingIcon={<span>⚙</span>}
            >
              Bộ lọc
              {activeFilterCount > 0 && (
                <Pill variant="blue" size="sm" className="catalog__filter-pill">
                  {activeFilterCount}
                </Pill>
              )}
            </Button>
            <Button
              variant="ai"
              onClick={() => toggleAiDrawer(true)}
              leadingIcon={<span>✦</span>}
            >
              AI tư vấn
            </Button>
          </>
        }
      />

      {/* Compare bar */}
      {compareMode && (
        <motion.div
          className="catalog__compare-bar"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="catalog__compare-info">
            <strong>Chế độ so sánh</strong>
            <span>Chọn 2-3 xe để so sánh</span>
          </div>
          <div className="catalog__compare-chips">
            {selectedForCompare.map((id) => {
              const v = vehicles.find((x) => x.id === id);
              return (
                <Pill
                  key={id}
                  variant="blue"
                  size="sm"
                  icon={<span>✓</span>}
                >
                  {v?.name ?? id}
                </Pill>
              );
            })}
          </div>
          <Button
            variant="primary"
            disabled={selectedForCompare.length < 2}
            onClick={goToCompare}
          >
            So sánh ({selectedForCompare.length})
          </Button>
        </motion.div>
      )}

      {/* Filter panel */}
      {showFilters && (
        <motion.div
          className="catalog__filters"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
        >
          <Card variant="outlined" padding="lg">
            <div className="catalog__filter-grid">
              <label className="catalog__filter">
                <span>Ngân sách tối đa</span>
                <select
                  value={filters.maxPrice ? filters.maxPrice.toString() : ''}
                  onChange={(e) =>
                    handleFilterChange({
                      maxPrice: e.target.value ? parseInt(e.target.value) : undefined,
                    })
                  }
                >
                  <option value="">Không giới hạn</option>
                  <option value="500000000">500 triệu</option>
                  <option value="700000000">700 triệu</option>
                  <option value="800000000">800 triệu</option>
                  <option value="1000000000">1 tỷ</option>
                  <option value="1500000000">1.5 tỷ</option>
                </select>
              </label>
              <label className="catalog__filter">
                <span>Số chỗ tối thiểu</span>
                <select
                  value={filters.minSeats ? filters.minSeats.toString() : ''}
                  onChange={(e) =>
                    handleFilterChange({
                      minSeats: e.target.value ? parseInt(e.target.value) : undefined,
                    })
                  }
                >
                  <option value="">Tất cả</option>
                  <option value="4">4 chỗ trở lên</option>
                  <option value="5">5 chỗ trở lên</option>
                  <option value="7">7 chỗ trở lên</option>
                </select>
              </label>
              <label className="catalog__filter">
                <span>Mục đích sử dụng</span>
                <select
                  value={filters.usage ?? ''}
                  onChange={(e) =>
                    handleFilterChange({
                      usage: (e.target.value as CatalogFilters['usage']) || undefined,
                    })
                  }
                >
                  <option value="">Tất cả</option>
                  <option value="family">Gia đình</option>
                  <option value="urban">Đô thị</option>
                  <option value="long_distance">Đường dài</option>
                  <option value="mixed">Đa dụng</option>
                </select>
              </label>
            </div>
            {activeFilterCount > 0 && (
              <button className="catalog__clear-filters" onClick={clearFilters}>
                Xóa tất cả bộ lọc
              </button>
            )}
          </Card>
        </motion.div>
      )}

      {/* Vehicle grid */}
      {vehicles.length === 0 ? (
        <EmptyState
          icon="🔍"
          title="Không có xe phù hợp"
          description="Thử điều chỉnh bộ lọc hoặc hỏi AI để được hỗ trợ"
          action={
            <Button variant="secondary" onClick={clearFilters}>
              Xóa bộ lọc
            </Button>
          }
        />
      ) : (
        <motion.div
          className="catalog__grid"
          variants={staggerParent(0.06, 0.1)}
          initial="hidden"
          animate="show"
        >
          {vehicles.map((v) => {
            const prices = v.variants.map((x) => x.price_vnd);
            return (
              <motion.div key={v.id} variants={fadeUp}>
                <VehicleCard
                  vehicle={{
                    id: v.id,
                    name: v.name,
                    segment: v.segment,
                    accentColor: resolveAccent(v.id),
                    minPrice: Math.min(...prices),
                    maxPrice: Math.max(...prices),
                    seatCount: v.variants[0]?.seat_count ?? 5,
                    rangeKm: v.variants[0]?.range_km ?? undefined,
                    variantCount: v.variants.length,
                  }}
                  formatPrice={fmt}
                  compareMode={compareMode}
                  isSelected={selectedForCompare.includes(v.id)}
                  onClick={() =>
                    updateUiContext({
                      page: 'detail',
                      vehicleId: v.id,
                      variantId: v.variants[0]?.variant_id ?? null,
                    })
                  }
                  onToggleCompare={() => toggleVehicleForCompare(v.id)}
                />
              </motion.div>
            );
          })}
        </motion.div>
      )}

      {/* Back */}
      <div className="catalog__back">
        <Link to="/" className="catalog__back-link">
          ← Về trang chủ
        </Link>
      </div>

      <style>{`
        .catalog { display: flex; flex-direction: column; gap: var(--vf-space-6); }
        .catalog-loading {
          display: flex; flex-direction: column; align-items: center; gap: var(--vf-space-3);
          padding: var(--vf-space-16) 0; color: var(--vf-muted);
        }
        .catalog-loading h2 { margin: 0; font-size: var(--vf-text-lg); }
        .catalog-loading p { margin: 0; font-size: var(--vf-text-sm); }
        .catalog__crumbs {
          display: flex; gap: 8px; align-items: center;
          font-size: var(--vf-text-sm); color: var(--vf-muted);
        }
        .catalog__crumbs a {
          color: var(--vf-blue-600); text-decoration: none; font-weight: var(--vf-weight-semibold);
        }
        .catalog__crumbs a:hover { text-decoration: underline; }
        .catalog__crumbs-current { color: var(--vf-ink); font-weight: var(--vf-weight-semibold); }
        .catalog__filter-pill { margin-left: 6px; }
        .catalog__compare-bar {
          display: flex; align-items: center; gap: var(--vf-space-3);
          padding: var(--vf-space-4) var(--vf-space-5);
          background: linear-gradient(135deg, var(--vf-blue-50) 0%, var(--vf-surface) 100%);
          border: 1px solid var(--vf-blue-200);
          border-radius: var(--vf-radius-xl);
          flex-wrap: wrap;
        }
        .catalog__compare-info {
          display: flex; flex-direction: column; gap: 2px;
        }
        .catalog__compare-info strong {
          font-size: var(--vf-text-sm); color: var(--vf-navy-800);
        }
        .catalog__compare-info span {
          font-size: var(--vf-text-xs); color: var(--vf-muted);
        }
        .catalog__compare-chips {
          display: flex; flex-wrap: wrap; gap: 6px; flex: 1;
        }
        .catalog__filters { overflow: hidden; }
        .catalog__filter-grid {
          display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--vf-space-4);
        }
        @media (max-width: 720px) { .catalog__filter-grid { grid-template-columns: 1fr; } }
        .catalog__filter {
          display: flex; flex-direction: column; gap: 6px;
          font-size: var(--vf-text-sm); font-weight: var(--vf-weight-semibold);
          color: var(--vf-ink-soft);
        }
        .catalog__filter select {
          padding: 12px 14px; border: 1px solid var(--vf-line); border-radius: var(--vf-radius-md);
          background: var(--vf-surface); font-size: var(--vf-text-base); color: var(--vf-ink);
        }
        .catalog__clear-filters {
          margin-top: var(--vf-space-3);
          background: none; border: 0;
          color: var(--vf-blue-600); font-weight: var(--vf-weight-semibold); cursor: pointer;
          font-size: var(--vf-text-sm);
        }
        .catalog__clear-filters:hover { text-decoration: underline; }
        .catalog__grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
          gap: var(--vf-space-5);
        }
        @media (max-width: 640px) { .catalog__grid { grid-template-columns: 1fr; } }
        .catalog__back { text-align: center; padding-top: var(--vf-space-4); }
        .catalog__back-link {
          color: var(--vf-blue-600); font-weight: var(--vf-weight-semibold); font-size: var(--vf-text-sm);
        }
        .catalog__back-link:hover { text-decoration: underline; }
      `}</style>
    </div>
  );
};

export default Catalog;
