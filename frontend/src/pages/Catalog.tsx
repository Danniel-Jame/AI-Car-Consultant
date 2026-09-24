/**
 * Catalog Page
 * Displays all vehicles with filtering capabilities
 */

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { ProfileCard } from '../components/ProfileCard';
import { fetchCatalog, fetchFilteredCatalog, formatPrice, formatRange } from '../services/catalogApi';
import type { Vehicle, CatalogFilters } from '../services/catalogApi';

export const Catalog: React.FC = () => {
  const { toggleAiDrawer, updateUiContext } = useAppStore();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<CatalogFilters>({});
  const [showFilters, setShowFilters] = useState(false);

  // Update UI context when on catalog page
  useEffect(() => {
    updateUiContext({ page: 'catalog', vehicleId: null, variantId: null });
  }, [updateUiContext]);

  // Fetch catalog data
  useEffect(() => {
    const loadCatalog = async () => {
      setLoading(true);
      setError(null);

      try {
        const data = Object.keys(filters).length > 0
          ? await fetchFilteredCatalog(filters)
          : await fetchCatalog();
        setVehicles(data);
      } catch (err) {
        console.error('Failed to load catalog:', err);
        setError('Không thể tải danh sách xe. Vui lòng thử lại.');
        // Fallback to empty list
        setVehicles([]);
      } finally {
        setLoading(false);
      }
    };

    loadCatalog();
  }, [filters]);

  const handleFilterChange = (newFilters: Partial<CatalogFilters>) => {
    setFilters(prev => ({ ...prev, ...newFilters }));
  };

  const clearFilters = () => {
    setFilters({});
  };

  const handleRecommend = () => {
    toggleAiDrawer(true);
  };

  if (loading) {
    return (
      <div className="p-8 max-w-5xl mx-auto">
        <div className="breadcrumbs">Trang chủ › Danh mục xe</div>
        <h1 className="text-2xl font-bold">Danh sách xe</h1>
        <div className="loading-state">
          <div className="spinner"></div>
          <p>Đang tải danh sách xe...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 max-w-5xl mx-auto">
        <div className="breadcrumbs">Trang chủ › Danh mục xe</div>
        <h1 className="text-2xl font-bold">Danh sách xe</h1>
        <div className="error-state">
          <p>{error}</p>
          <button className="btn outline" onClick={() => setFilters({})}>
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="catalog-page p-8 max-w-6xl mx-auto">
      {/* Breadcrumbs */}
      <div className="breadcrumbs">
        <Link to="/">Trang chủ</Link> › <span>Danh mục xe</span>
      </div>

      {/* Page Header */}
      <div className="catalog-header">
        <div>
          <h1 className="text-2xl font-bold">Danh sách xe VinFast</h1>
          <p className="muted">{vehicles.length} dòng xe</p>
        </div>
        <div className="catalog-actions">
          <button
            className="btn outline"
            onClick={() => setShowFilters(!showFilters)}
          >
            {showFilters ? 'Ẩn bộ lọc' : 'Bộ lọc'}
            {Object.keys(filters).length > 0 && (
              <span className="filter-badge">{Object.keys(filters).length}</span>
            )}
          </button>
          <button className="btn blue" onClick={() => toggleAiDrawer(true)}>
            ✦ Nhờ AI lọc giúp
          </button>
        </div>
      </div>

      {/* Filter Panel */}
      {showFilters && (
        <div className="filter-panel">
          <div className="filter-grid">
            <div className="filter-group">
              <label>Ngân sách tối đa</label>
              <select
                value={filters.maxPrice || ''}
                onChange={(e) => handleFilterChange({
                  maxPrice: e.target.value ? parseInt(e.target.value) : undefined
                })}
              >
                <option value="">Không giới hạn</option>
                <option value="500000000">500 triệu</option>
                <option value="700000000">700 triệu</option>
                <option value="800000000">800 triệu</option>
                <option value="1000000000">1 tỷ</option>
                <option value="1500000000">1.5 tỷ</option>
              </select>
            </div>

            <div className="filter-group">
              <label>Số chỗ tối thiểu</label>
              <select
                value={filters.minSeats || ''}
                onChange={(e) => handleFilterChange({
                  minSeats: e.target.value ? parseInt(e.target.value) : undefined
                })}
              >
                <option value="">Tất cả</option>
                <option value="4">4 chỗ trở lên</option>
                <option value="5">5 chỗ trở lên</option>
                <option value="7">7 chỗ trở lên</option>
              </select>
            </div>

            <div className="filter-group">
              <label>Mục đích sử dụng</label>
              <select
                value={filters.usage || ''}
                onChange={(e) => handleFilterChange({
                  usage: e.target.value as CatalogFilters['usage'] || undefined
                })}
              >
                <option value="">Tất cả</option>
                <option value="family">Gia đình</option>
                <option value="urban">Đô thị</option>
                <option value="long_distance">Đường dài</option>
                <option value="mixed">Đa dụng</option>
              </select>
            </div>
          </div>

          {Object.keys(filters).length > 0 && (
            <button className="btn-link" onClick={clearFilters}>
              Xóa bộ lọc
            </button>
          )}
        </div>
      )}

      {/* Vehicle Grid */}
      <div className="catalog-grid">
        {vehicles.length === 0 ? (
          <div className="empty-state">
            <p>Không có xe nào phù hợp với bộ lọc.</p>
            <button className="btn outline" onClick={clearFilters}>
              Xóa bộ lọc
            </button>
          </div>
        ) : (
          vehicles.map(vehicle => (
            <VehicleCard key={vehicle.id} vehicle={vehicle} />
          ))
        )}
      </div>

      {/* Profile Sidebar (for recommendation) */}
      <div className="catalog-sidebar">
        <ProfileCard onRecommend={handleRecommend} />
      </div>

      {/* Back Link */}
      <div className="mt-8">
        <Link to="/" className="text-blue-500 underline">
          ← Về trang chủ
        </Link>
      </div>
    </div>
  );
};

// Vehicle Card Component
const VehicleCard: React.FC<{ vehicle: Vehicle }> = ({ vehicle }) => {
  const { updateUiContext } = useAppStore();
  const primaryVariant = vehicle.variants[0];

  const handleClick = () => {
    updateUiContext({
      page: 'detail',
      vehicleId: vehicle.id,
      variantId: primaryVariant?.variant_id || null
    });
  };

  // Find best price range
  const prices = vehicle.variants.map(v => v.price_vnd);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);

  return (
    <div className="vehicle-card" onClick={handleClick}>
      <div className="vehicle-image">
        {/* Placeholder for vehicle image */}
        <div className="vehicle-image-placeholder">
          <span>{vehicle.name.charAt(0)}</span>
        </div>
      </div>

      <div className="vehicle-info">
        <h3 className="vehicle-name">{vehicle.name}</h3>
        <p className="vehicle-segment muted">{vehicle.segment}</p>

        {primaryVariant && (
          <div className="vehicle-specs">
            <div className="spec-item">
              <span className="spec-label">Giá</span>
              <span className="spec-value">{formatPrice(minPrice)}</span>
              {minPrice !== maxPrice && (
                <span className="spec-note"> - {formatPrice(maxPrice)}</span>
              )}
            </div>
            <div className="spec-item">
              <span className="spec-label">Số chỗ</span>
              <span className="spec-value">{primaryVariant.seat_count}</span>
            </div>
            {primaryVariant.range_km && (
              <div className="spec-item">
                <span className="spec-label">Range</span>
                <span className="spec-value">{formatRange(primaryVariant.range_km)}</span>
              </div>
            )}
          </div>
        )}

        {vehicle.variants.length > 1 && (
          <p className="vehicle-variants-count muted">
            {vehicle.variants.length} phiên bản
          </p>
        )}
      </div>
    </div>
  );
};

export default Catalog;
