/**
 * Catalog Page - Premium Vehicle Browser
 * Displays VinFast vehicles with smart filtering and AI recommendations
 */

import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { ProfileCard } from '../components/ProfileCard';
import { fetchCatalog, fetchFilteredCatalog, formatPrice, formatRange, type Vehicle } from '../services/catalogApi';
import type { CatalogFilters } from '../services/catalogApi';
import './Catalog.css';

export const Catalog: React.FC = () => {
  const { toggleAiDrawer, updateUiContext, shortlistedVehicleIds, setStage } = useAppStore();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<CatalogFilters>({});
  const [showFilters, setShowFilters] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [selectedForCompare, setSelectedForCompare] = useState<string[]>([]);
  const navigate = useNavigate();

  // Update UI context when on catalog page
  useEffect(() => {
    updateUiContext({ page: 'catalog', vehicleId: null, variantId: null });
    setStage('explore');
  }, [updateUiContext, setStage]);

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

  const toggleCompareMode = () => {
    setCompareMode(!compareMode);
    setSelectedForCompare([]);
  };

  const toggleVehicleForCompare = (vehicleId: string) => {
    if (selectedForCompare.includes(vehicleId)) {
      setSelectedForCompare(prev => prev.filter(id => id !== vehicleId));
    } else if (selectedForCompare.length < 3) {
      setSelectedForCompare(prev => [...prev, vehicleId]);
    }
  };

  const goToCompare = () => {
    if (selectedForCompare.length >= 2) {
      navigate(`/compare?ids=${selectedForCompare.join(',')}`);
    }
  };

  const activeFilterCount = Object.keys(filters).filter(
    k => filters[k as keyof CatalogFilters] !== undefined
  ).length;

  if (loading) {
    return (
      <div className="catalog-page">
        <div className="catalog-loading">
          <div className="loading-spinner"></div>
          <h2>Đang tải danh sách xe...</h2>
          <p>Vui lòng chờ trong giây lát</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="catalog-page">
        <div className="catalog-error">
          <div className="error-icon">⚠️</div>
          <h2>Đã xảy ra lỗi</h2>
          <p>{error}</p>
          <button className="btn primary" onClick={() => setFilters({})}>
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="catalog-page">
      {/* Header */}
      <header className="catalog-header">
        <div className="breadcrumbs">
          <Link to="/">Trang chủ</Link> › <span>Danh mục xe</span>
        </div>
        
        <div className="header-row">
          <div className="header-title">
            <h1>Danh sách xe VinFast</h1>
            <p>{vehicles.length} dòng xe điện</p>
          </div>
          
          <div className="header-actions">
            <button 
              className={`btn ${compareMode ? 'primary' : 'outline'}`}
              onClick={toggleCompareMode}
            >
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                <path d="M9 1v16M1 9h16M4 4l10 10M14 4L4 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
              {compareMode ? 'Hủy so sánh' : 'So sánh'}
            </button>
            
            <button
              className="btn outline"
              onClick={() => setShowFilters(!showFilters)}
            >
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                <path d="M2 5h14M4 9h10M6 13h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
              Bộ lọc
              {activeFilterCount > 0 && (
                <span className="filter-count">{activeFilterCount}</span>
              )}
            </button>
            
            <button className="btn blue" onClick={() => toggleAiDrawer(true)}>
              <span className="ai-icon">✦</span>
              AI tư vấn
            </button>
          </div>
        </div>
      </header>

      {/* Compare Bar */}
      {compareMode && (
        <div className="compare-bar">
          <div className="compare-info">
            <span className="compare-label">Chế độ so sánh</span>
            <span className="compare-hint">Chọn 2-3 xe để so sánh</span>
          </div>
          <div className="compare-selected">
            {selectedForCompare.map(id => {
              const v = vehicles.find(v => v.id === id);
              return (
                <div key={id} className="selected-chip">
                  <span>{v?.name || id}</span>
                  <button onClick={() => toggleVehicleForCompare(id)}>×</button>
                </div>
              );
            })}
          </div>
          <button 
            className="btn primary"
            disabled={selectedForCompare.length < 2}
            onClick={goToCompare}
          >
            So sánh ({selectedForCompare.length})
          </button>
        </div>
      )}

      {/* Filter Panel */}
      {showFilters && (
        <div className="filter-panel">
          <div className="filter-grid">
            <div className="filter-group">
              <label>Ngân sách tối đa</label>
              <select
                value={filters.maxPrice ? filters.maxPrice.toString() : ''}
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
                value={filters.minSeats ? filters.minSeats.toString() : ''}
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

          {activeFilterCount > 0 && (
            <button className="btn-link clear-filters" onClick={clearFilters}>
              Xóa tất cả bộ lọc
            </button>
          )}
        </div>
      )}

      {/* Vehicle Grid */}
      {vehicles.length === 0 ? (
        <div className="catalog-empty">
          <div className="empty-icon">🔍</div>
          <h3>Không có xe phù hợp</h3>
          <p>Thử điều chỉnh bộ lọc hoặc hỏi AI để được hỗ trợ</p>
          <button className="btn outline" onClick={clearFilters}>
            Xóa bộ lọc
          </button>
        </div>
      ) : (
        <div className="catalog-grid">
          {vehicles.map(vehicle => (
            <VehicleCard 
              key={vehicle.id} 
              vehicle={vehicle}
              compareMode={compareMode}
              isSelected={selectedForCompare.includes(vehicle.id)}
              onToggleCompare={() => toggleVehicleForCompare(vehicle.id)}
            />
          ))}
        </div>
      )}

      {/* Profile Sidebar */}
      <div className="catalog-sidebar">
        <ProfileCard onRecommend={() => toggleAiDrawer(true)} />
      </div>

      {/* Back Link */}
      <div className="catalog-back">
        <Link to="/" className="btn-link">← Về trang chủ</Link>
      </div>
    </div>
  );
};

// Vehicle Card Component
interface VehicleCardProps {
  vehicle: Vehicle;
  compareMode: boolean;
  isSelected: boolean;
  onToggleCompare: () => void;
}

const VehicleCard: React.FC<VehicleCardProps> = ({ 
  vehicle, 
  compareMode, 
  isSelected,
  onToggleCompare 
}) => {
  const { updateUiContext } = useAppStore();
  const primaryVariant = vehicle.variants[0];

  const handleClick = () => {
    if (compareMode) {
      onToggleCompare();
    } else {
      updateUiContext({
        page: 'detail',
        vehicleId: vehicle.id,
        variantId: primaryVariant?.id || null
      });
    }
  };

  // Find price range
  const prices = vehicle.variants.map(v => v.price_vnd);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);

  // Get primary color for vehicle
  const vehicleColors: Record<string, string> = {
    'vehicle-x3': '#4A90D9',
    'vehicle-x5': '#2ECC71',
    'vehicle-x8': '#E74C3C',
    'vehicle-x9': '#9B59B6',
  };
  const accentColor = vehicleColors[vehicle.id] || '#146cff';

  return (
    <div 
      className={`vehicle-card ${isSelected ? 'selected' : ''}`}
      onClick={handleClick}
    >
      {compareMode && (
        <div className="compare-checkbox">
          <div className={`checkbox ${isSelected ? 'checked' : ''}`}>
            {isSelected && <span>✓</span>}
          </div>
        </div>
      )}
      
      <div className="vehicle-image">
        <div 
          className="vehicle-color-accent"
          style={{ background: accentColor }}
        ></div>
        <div className="vehicle-visual">
          <div className="vehicle-silhouette">
            <span>{vehicle.name.charAt(0)}</span>
          </div>
        </div>
      </div>

      <div className="vehicle-info">
        <h3 className="vehicle-name">{vehicle.name}</h3>
        <p className="vehicle-segment">{vehicle.segment}</p>

        {primaryVariant && (
          <div className="vehicle-specs">
            <div className="spec-item">
              <span className="spec-label">Giá từ</span>
              <span className="spec-value price">{formatPrice(minPrice)}</span>
              {minPrice !== maxPrice && (
                <span className="spec-note">- {formatPrice(maxPrice)}</span>
              )}
            </div>
            <div className="spec-item">
              <span className="spec-label">Số chỗ</span>
              <span className="spec-value">{primaryVariant.seat_count}</span>
            </div>
            {primaryVariant.range_km && (
              <div className="spec-item">
                <span className="spec-label">Tầm hoạt động</span>
                <span className="spec-value">{formatRange(primaryVariant.range_km)}</span>
              </div>
            )}
          </div>
        )}

        {vehicle.variants.length > 1 && (
          <p className="vehicle-variants-count">
            {vehicle.variants.length} phiên bản
          </p>
        )}

        <div className="vehicle-actions">
          <button className="btn primary btn-sm">
            Xem chi tiết
          </button>
          {compareMode && (
            <button 
              className={`btn ${isSelected ? 'outline' : 'blue'} btn-sm`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleCompare();
              }}
            >
              {isSelected ? 'Bỏ chọn' : 'Chọn so sánh'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default Catalog;
