/**
 * Compare Page - So sánh chi tiết 2-3 dòng xe VinFast
 * Premium comparison interface với AI insights
 */

import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fetchVehicle, type Vehicle, type VehicleVariant, formatPrice, formatRange } from '../services/catalogApi';
import { useAppStore } from '../store/useAppStore';
import './Compare.css';

interface CompareVehicle {
  vehicle: Vehicle;
  selectedVariant: VehicleVariant;
}

interface SpecComparison {
  label: string;
  values: (string | number | null)[];
  better: number[]; // indices of better values
  unit?: string;
}

export const Compare: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [vehicles, setVehicles] = useState<CompareVehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeSpecTab, setActiveSpecTab] = useState('overview');
  const { toggleAiDrawer } = useAppStore();

  // Get vehicle IDs from URL params
  const vehicleIds = searchParams.get('ids')?.split(',').filter(Boolean) || [];

  // Fetch vehicles
  useEffect(() => {
    const loadVehicles = async () => {
      if (vehicleIds.length === 0) {
        setLoading(false);
        return;
      }

      setLoading(true);
      const loaded: CompareVehicle[] = [];

      for (const id of vehicleIds) {
        const vehicle = await fetchVehicle(id);
        if (vehicle && vehicle.variants.length > 0) {
          loaded.push({
            vehicle,
            selectedVariant: vehicle.variants[0],
          });
        }
      }

      setVehicles(loaded);
      setLoading(false);
    };

    loadVehicles();
  }, [vehicleIds.join(',')]);

  // Handle variant selection
  const handleVariantChange = (vehicleIndex: number, variantId: string) => {
    const vehicle = vehicles[vehicleIndex].vehicle;
    const variant = vehicle.variants.find(v => v.id === variantId);
    if (variant) {
      const newVehicles = [...vehicles];
      newVehicles[vehicleIndex] = { ...newVehicles[vehicleIndex], selectedVariant: variant };
      setVehicles(newVehicles);
    }
  };

  // Add/remove vehicle
  const updateCompare = (addId?: string, removeId?: string) => {
    let newIds = [...vehicleIds];
    if (removeId) {
      newIds = newIds.filter(id => id !== removeId);
    }
    if (addId && !newIds.includes(addId) && newIds.length < 3) {
      newIds.push(addId);
    }
    setSearchParams({ ids: newIds.join(',') });
  };

  // Spec comparisons
  const getSpecComparisons = (): SpecComparison[] => {
    if (vehicles.length < 2) return [];

    const comparisons: SpecComparison[] = [
      {
        label: 'Giá',
        values: vehicles.map(v => formatPrice(v.selectedVariant.price_vnd)),
        better: [Math.min(...vehicles.map(v => v.selectedVariant.price_vnd))],
        unit: 'VND',
      },
      {
        label: 'Số chỗ',
        values: vehicles.map(v => v.selectedVariant.seat_count),
        better: [Math.max(...vehicles.map(v => v.selectedVariant.seat_count))],
      },
      {
        label: 'Tầm hoạt động',
        values: vehicles.map(v => v.selectedVariant.range_km ? `${v.selectedVariant.range_km} km` : 'N/A'),
        better: [Math.max(...vehicles.map(v => v.selectedVariant.range_km || 0))],
        unit: 'km',
      },
      {
        label: 'Dung lượng pin',
        values: vehicles.map(v => v.selectedVariant.battery_kwh ? `${v.selectedVariant.battery_kwh} kWh` : 'N/A'),
        better: [Math.max(...vehicles.map(v => v.selectedVariant.battery_kwh || 0))],
        unit: 'kWh',
      },
    ];

    return comparisons;
  };

  if (loading) {
    return (
      <div className="compare-page">
        <div className="compare-loading">
          <div className="loading-spinner"></div>
          <p>Đang tải thông tin xe...</p>
        </div>
      </div>
    );
  }

  if (vehicles.length < 2) {
    return (
      <div className="compare-page">
        <div className="compare-empty">
          <div className="empty-icon">⚖️</div>
          <h2>So sánh xe VinFast</h2>
          <p>Chọn ít nhất 2 dòng xe để so sánh</p>
          <Link to="/catalog" className="btn primary">Khám phá danh mục xe</Link>
        </div>
      </div>
    );
  }

  const specComparisons = getSpecComparisons();

  return (
    <div className="compare-page">
      {/* Header */}
      <header className="compare-header">
        <div className="compare-breadcrumbs">
          <Link to="/">Trang chủ</Link> › <Link to="/catalog">Danh mục xe</Link> › <span>So sánh</span>
        </div>
        <div className="compare-title-row">
          <h1>So sánh {vehicles.length} dòng xe</h1>
          <button className="btn blue ai-btn" onClick={() => toggleAiDrawer(true)}>
            ✦ Hỏi AI về sự khác biệt
          </button>
        </div>
      </header>

      {/* Vehicle Cards */}
      <div className="compare-vehicles">
        {vehicles.map((item, idx) => (
          <div key={item.vehicle.id} className="compare-card">
            <div className="card-image">
              <div className={`vehicle-color-stripe color-${idx}`}></div>
              <div className="vehicle-silhouette">
                <span>{item.vehicle.name.charAt(0)}</span>
              </div>
              <button 
                className="remove-btn"
                onClick={() => updateCompare(undefined, item.vehicle.id)}
              >
                ×
              </button>
            </div>
            <div className="card-body">
              <h3>{item.vehicle.name}</h3>
              <p className="segment">{item.vehicle.segment}</p>
              
              {/* Variant Selector */}
              {item.vehicle.variants.length > 1 && (
                <div className="variant-selector">
                  <label>Phiên bản:</label>
                  <select
                    value={item.selectedVariant.id}
                    onChange={(e) => handleVariantChange(idx, e.target.value)}
                  >
                    {item.vehicle.variants.map(v => (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Price */}
              <div className="price-display">
                <span className="price-label">Giá</span>
                <span className="price-value">{formatPrice(item.selectedVariant.price_vnd)}</span>
              </div>
            </div>
          </div>
        ))}

        {/* Add Vehicle Card */}
        {vehicles.length < 3 && (
          <div className="compare-card add-card">
            <Link to="/catalog" className="add-link">
              <div className="add-icon">+</div>
              <p>Thêm xe để so sánh</p>
            </Link>
          </div>
        )}
      </div>

      {/* Spec Tabs */}
      <div className="spec-tabs">
        <button 
          className={`tab ${activeSpecTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveSpecTab('overview')}
        >
          Tổng quan
        </button>
        <button 
          className={`tab ${activeSpecTab === 'performance' ? 'active' : ''}`}
          onClick={() => setActiveSpecTab('performance')}
        >
          Vận hành
        </button>
        <button 
          className={`tab ${activeSpecTab === 'features' ? 'active' : ''}`}
          onClick={() => setActiveSpecTab('features')}
        >
          Tính năng
        </button>
        <button 
          className={`tab ${activeSpecTab === 'safety' ? 'active' : ''}`}
          onClick={() => setActiveSpecTab('safety')}
        >
          An toàn
        </button>
      </div>

      {/* Spec Table */}
      <div className="spec-table-container">
        <table className="spec-table">
          <tbody>
            {activeSpecTab === 'overview' && specComparisons.map((spec, idx) => (
              <tr key={idx}>
                <th>{spec.label}</th>
                {spec.values.map((val, vIdx) => (
                  <td 
                    key={vIdx} 
                    className={spec.better.includes(vIdx) ? 'better' : ''}
                  >
                    {val}
                    {spec.better.includes(vIdx) && <span className="better-badge">✓ Tốt nhất</span>}
                  </td>
                ))}
                {vehicles.length < 3 && <td></td>}
              </tr>
            ))}

            {activeSpecTab === 'performance' && (
              <>
                <tr>
                  <th>Loại nhiên liệu</th>
                  {vehicles.map(() => <td>Điện hoàn toàn 🔋</td>)}
                  {vehicles.length < 3 && <td></td>}
                </tr>
                <tr>
                  <th>Công suất</th>
                  {vehicles.map(v => (
                    <td key={v.vehicle.id}>
                      {v.selectedVariant.range_km && v.selectedVariant.range_km > 500 ? '~150 kW' : '~100-130 kW'}
                    </td>
                  ))}
                  {vehicles.length < 3 && <td></td>}
                </tr>
                <tr>
                  <th>Quãng đường sau 1 đêm sạc</th>
                  {vehicles.map(v => (
                    <td key={v.vehicle.id}>{formatRange(v.selectedVariant.range_km)}</td>
                  ))}
                  {vehicles.length < 3 && <td></td>}
                </tr>
              </>
            )}

            {activeSpecTab === 'features' && (
              <>
                {vehicles.map(v => v.selectedVariant.features).flat()
                  .filter((f, i, arr) => arr.findIndex(x => x.code === f.code) === i)
                  .map(feature => (
                    <tr key={feature.code}>
                      <th>{feature.name}</th>
                      {vehicles.map(v => (
                        <td key={v.vehicle.id}>
                          {v.selectedVariant.features.some(f => f.code === feature.code) 
                            ? <span className="feature-check">✓</span> 
                            : <span className="feature-none">—</span>
                          }
                        </td>
                      ))}
                      {vehicles.length < 3 && <td></td>}
                    </tr>
                  ))}
              </>
            )}

            {activeSpecTab === 'safety' && (
              <>
                <tr>
                  <th>Camera 360°</th>
                  {vehicles.map(v => (
                    <td key={v.vehicle.id}>
                      {v.selectedVariant.features.some(f => f.code === 'camera-360') 
                        ? <span className="feature-check">✓</span> 
                        : <span className="feature-none">—</span>
                      }
                    </td>
                  ))}
                  {vehicles.length < 3 && <td></td>}
                </tr>
                <tr>
                  <th>Cảnh báo lệch làn</th>
                  <td colspan={vehicles.length}>✓ Trang bị tiêu chuẩn</td>
                  {vehicles.length < 3 && <td></td>}
                </tr>
                <tr>
                  <th>Hỗ trợ đỗ xe tự động</th>
                  <td colspan={vehicles.length}>✓ Trang bị tiêu chuẩn</td>
                  {vehicles.length < 3 && <td></td>}
                </tr>
              </>
            )}
          </tbody>
        </table>
      </div>

      {/* AI Insight */}
      <div className="ai-insight-card">
        <div className="insight-icon">✦</div>
        <div className="insight-content">
          <h4>Bạn vẫn phân vân?</h4>
          <p>Hỏi AI VinFast để được tư vấn riêng dựa trên nhu cầu thực tế của bạn</p>
        </div>
        <button className="btn primary" onClick={() => toggleAiDrawer(true)}>
          Tư vấn ngay
        </button>
      </div>

      {/* Navigation */}
      <div className="compare-nav">
        <Link to="/catalog" className="btn outline">← Quay lại danh mục</Link>
        <Link to="/profile" className="btn blue">Xác nhận nhu cầu của bạn</Link>
      </div>
    </div>
  );
};
