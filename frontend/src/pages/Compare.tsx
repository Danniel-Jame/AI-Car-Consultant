/**
 * Compare — So sánh chi tiết 2-3 dòng xe VinFast
 * Refactored: uses PageHead, Button, Card, Pill, EmptyState.
 * Zero business-logic changes.
 */

import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  fetchVehicle,
  formatPrice as fmt,
  formatRange,
  type Vehicle,
  type VehicleVariant,
} from '../services/catalogApi';
import { useAppStore } from '../store/useAppStore';
import { PageHead } from '../components/layout/PageHead';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Pill } from '../components/ui/Pill';
import { EmptyState } from '../components/ui/EmptyState';
import { Spinner } from '../components/ui/Spinner';
import { fadeUp, staggerParent } from '../lib/motion';

interface CompareVehicle {
  vehicle: Vehicle;
  selectedVariant: VehicleVariant;
}

interface SpecComparison {
  label: string;
  values: (string | number | null)[];
  better: number[];
  unit?: string;
}

const VEHICLE_COLORS = ['#4A90D9', '#2ECC71', '#E74C3C'];

export const Compare = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [vehicles, setVehicles] = useState<CompareVehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeSpecTab, setActiveSpecTab] = useState('overview');
  const { toggleAiDrawer } = useAppStore();

  const vehicleIds = searchParams.get('ids')?.split(',').filter(Boolean) ?? [];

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
          loaded.push({ vehicle, selectedVariant: vehicle.variants[0] });
        }
      }
      setVehicles(loaded);
      setLoading(false);
    };
    loadVehicles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicleIds.join(',')]);

  const handleVariantChange = (vehicleIndex: number, variantId: string) => {
    const vehicle = vehicles[vehicleIndex].vehicle;
    const variant = vehicle.variants.find((v) => v.variant_id === variantId);
    if (variant) {
      const next = [...vehicles];
      next[vehicleIndex] = { ...next[vehicleIndex], selectedVariant: variant };
      setVehicles(next);
    }
  };

  const updateCompare = (addId?: string, removeId?: string) => {
    let newIds = [...vehicleIds];
    if (removeId) newIds = newIds.filter((id) => id !== removeId);
    if (addId && !newIds.includes(addId) && newIds.length < 3) newIds.push(addId);
    setSearchParams({ ids: newIds.join(',') });
  };

  const getSpecComparisons = (): SpecComparison[] => {
    if (vehicles.length < 2) return [];
    return [
      {
        label: 'Giá',
        values: vehicles.map((v) => fmt(v.selectedVariant.price_vnd)),
        better: [vehicles.reduce((min, v, i, arr) => (v.selectedVariant.price_vnd < arr[min].selectedVariant.price_vnd ? i : min), 0)],
        unit: 'VND',
      },
      {
        label: 'Số chỗ',
        values: vehicles.map((v) => v.selectedVariant.seat_count),
        better: [vehicles.reduce((max, v, i, arr) => (v.selectedVariant.seat_count > arr[max].selectedVariant.seat_count ? i : max), 0)],
      },
      {
        label: 'Tầm hoạt động',
        values: vehicles.map((v) => (v.selectedVariant.range_km ? `${v.selectedVariant.range_km} km` : 'N/A')),
        better: [vehicles.reduce((max, v, i, arr) => ((v.selectedVariant.range_km ?? 0) > (arr[max].selectedVariant.range_km ?? 0) ? i : max), 0)],
        unit: 'km',
      },
      {
        label: 'Dung lượng pin',
        values: vehicles.map((v) => (v.selectedVariant.battery_kwh ? `${v.selectedVariant.battery_kwh} kWh` : 'N/A')),
        better: [vehicles.reduce((max, v, i, arr) => ((v.selectedVariant.battery_kwh ?? 0) > (arr[max].selectedVariant.battery_kwh ?? 0) ? i : max), 0)],
        unit: 'kWh',
      },
    ];
  };

  if (loading) {
    return (
      <div className="compare-loading">
        <Spinner size={40} />
        <p>Đang tải thông tin xe...</p>
      </div>
    );
  }

  if (vehicles.length < 2) {
    return (
      <EmptyState
        icon="⚖️"
        title="So sánh xe VinFast"
        description="Chọn ít nhất 2 dòng xe để so sánh"
        action={
          <Link to="/catalog">
            <Button variant="primary">Khám phá danh mục xe</Button>
          </Link>
        }
      />
    );
  }

  const specComparisons = getSpecComparisons();

  return (
    <div className="compare">
      <nav className="compare__crumbs">
        <Link to="/">Trang chủ</Link>
        <span>/</span>
        <Link to="/catalog">Danh mục xe</Link>
        <span>/</span>
        <span className="compare__crumbs-current">So sánh</span>
      </nav>

      <PageHead
        eyebrow={`${vehicles.length} dòng xe`}
        title={`So sánh ${vehicles.length} dòng xe`}
        actions={
          <Button variant="ai" onClick={() => toggleAiDrawer(true)} leadingIcon={<span>✦</span>}>
            Hỏi AI về sự khác biệt
          </Button>
        }
      />

      {/* Vehicle cards */}
      <motion.div className="compare__vehicles" variants={staggerParent(0.08, 0.05)} initial="hidden" animate="show">
        {vehicles.map((item, idx) => (
          <motion.div key={item.vehicle.id} variants={fadeUp}>
            <Card variant="elevated" padding="none" className="compare__card">
              <div className="compare__card-visual" style={{ '--accent': VEHICLE_COLORS[idx] } as React.CSSProperties}>
                <div className="compare__card-stripe" />
                <div className="compare__card-car">
                  <span>{item.vehicle.name.charAt(0)}</span>
                </div>
                <button className="compare__card-remove" onClick={() => updateCompare(undefined, item.vehicle.id)}>
                  ×
                </button>
              </div>
              <div className="compare__card-body">
                <h3>{item.vehicle.name}</h3>
                <Pill variant="neutral" size="sm">{item.vehicle.segment}</Pill>

                {item.vehicle.variants.length > 1 && (
                  <label className="compare__variant">
                    <span>Phiên bản:</span>
                    <select
                      value={item.selectedVariant.variant_id}
                      onChange={(e) => handleVariantChange(idx, e.target.value)}
                    >
                      {item.vehicle.variants.map((v) => (
                        <option key={v.variant_id} value={v.variant_id}>{v.name}</option>
                      ))}
                    </select>
                  </label>
                )}

                <div className="compare__price">
                  <span className="compare__price-label">Giá</span>
                  <span className="compare__price-value">{fmt(item.selectedVariant.price_vnd)}</span>
                </div>
              </div>
            </Card>
          </motion.div>
        ))}

        {vehicles.length < 3 && (
          <Link to="/catalog" className="compare__add">
            <Card variant="outlined" padding="lg" interactive className="compare__add-card">
              <div className="compare__add-icon">+</div>
              <p>Thêm xe để so sánh</p>
            </Card>
          </Link>
        )}
      </motion.div>

      {/* Spec tabs */}
      <div className="compare__tabs">
        {[
          { key: 'overview', label: 'Tổng quan' },
          { key: 'performance', label: 'Vận hành' },
          { key: 'features', label: 'Tính năng' },
          { key: 'safety', label: 'An toàn' },
        ].map((t) => (
          <button
            key={t.key}
            className={`compare__tab ${activeSpecTab === t.key ? 'is-active' : ''}`}
            onClick={() => setActiveSpecTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Spec table */}
      <Card variant="elevated" padding="none" className="compare__spec-card">
        <table className="compare__spec-table">
          <tbody>
            {activeSpecTab === 'overview' &&
              specComparisons.map((spec, idx) => (
                <tr key={idx}>
                  <th>{spec.label}</th>
                  {spec.values.map((val, vIdx) => (
                    <td key={vIdx} className={spec.better.includes(vIdx) ? 'is-better' : ''}>
                      {val}
                      {spec.better.includes(vIdx) && <Pill variant="green" size="sm">✓ Tốt nhất</Pill>}
                    </td>
                  ))}
                  {vehicles.length < 3 && <td />}
                </tr>
              ))}

            {activeSpecTab === 'performance' && (
              <>
                <tr>
                  <th>Loại nhiên liệu</th>
                  {vehicles.map(() => <td>Điện hoàn toàn 🔋</td>)}
                  {vehicles.length < 3 && <td />}
                </tr>
                <tr>
                  <th>Công suất</th>
                  {vehicles.map((v) => (
                    <td key={v.vehicle.id}>
                      {v.selectedVariant.range_km && v.selectedVariant.range_km > 500 ? '~150 kW' : '~100-130 kW'}
                    </td>
                  ))}
                  {vehicles.length < 3 && <td />}
                </tr>
                <tr>
                  <th>Quãng đường sau 1 đêm sạc</th>
                  {vehicles.map((v) => (
                    <td key={v.vehicle.id}>{formatRange(v.selectedVariant.range_km)}</td>
                  ))}
                  {vehicles.length < 3 && <td />}
                </tr>
              </>
            )}

            {activeSpecTab === 'features' && (
              <>
                {Array.from(new Set(vehicles.flatMap((v) => v.selectedVariant.features))).map(
                  (feature) => (
                    <tr key={feature}>
                      <th>{feature}</th>
                      {vehicles.map((v) => (
                        <td key={v.vehicle.id}>
                          {v.selectedVariant.features.includes(feature) ? (
                            <span className="compare__check">✓</span>
                          ) : (
                            <span className="compare__dash">—</span>
                          )}
                        </td>
                      ))}
                      {vehicles.length < 3 && <td />}
                    </tr>
                  ),
                )}
              </>
            )}

            {activeSpecTab === 'safety' && (
              <>
                <tr>
                  <th>Camera 360°</th>
                  {vehicles.map((v) => (
                    <td key={v.vehicle.id}>
                      {v.selectedVariant.features.includes('camera-360') ? (
                        <span className="compare__check">✓</span>
                      ) : (
                        <span className="compare__dash">—</span>
                      )}
                    </td>
                  ))}
                  {vehicles.length < 3 && <td />}
                </tr>
                <tr>
                  <th>Cảnh báo lệch làn</th>
                  <td colSpan={vehicles.length}>✓ Trang bị tiêu chuẩn</td>
                  {vehicles.length < 3 && <td />}
                </tr>
                <tr>
                  <th>Hỗ trợ đỗ xe tự động</th>
                  <td colSpan={vehicles.length}>✓ Trang bị tiêu chuẩn</td>
                  {vehicles.length < 3 && <td />}
                </tr>
              </>
            )}
          </tbody>
        </table>
      </Card>

      {/* AI Insight */}
      <Card variant="gradient" padding="lg" className="compare__insight">
        <div className="compare__insight-icon">✦</div>
        <div className="compare__insight-body">
          <h4>Bạn vẫn phân vân?</h4>
          <p>Hỏi AI VinFast để được tư vấn riêng dựa trên nhu cầu thực tế của bạn</p>
        </div>
        <Button variant="primary" onClick={() => toggleAiDrawer(true)}>
          Tư vấn ngay
        </Button>
      </Card>

      {/* Nav */}
      <div className="compare__nav">
        <Link to="/catalog">
          <Button variant="secondary">← Quay lại danh mục</Button>
        </Link>
        <Link to="/profile">
          <Button variant="ai">Xác nhận nhu cầu của bạn</Button>
        </Link>
      </div>

      <style>{`
        .compare { display: flex; flex-direction: column; gap: var(--vf-space-6); }
        .compare-loading {
          display: flex; flex-direction: column; align-items: center; gap: var(--vf-space-3);
          padding: var(--vf-space-16) 0; color: var(--vf-muted);
        }
        .compare__crumbs { display: flex; gap: 8px; align-items: center; font-size: var(--vf-text-sm); color: var(--vf-muted); }
        .compare__crumbs a { color: var(--vf-blue-600); font-weight: var(--vf-weight-semibold); }
        .compare__crumbs a:hover { text-decoration: underline; }
        .compare__crumbs-current { color: var(--vf-ink); font-weight: var(--vf-weight-semibold); }
        .compare__vehicles {
          display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
          gap: var(--vf-space-4);
        }
        .compare__card {
          overflow: hidden; display: flex; flex-direction: column;
        }
        .compare__card-visual {
          position: relative; aspect-ratio: 16 / 9;
          background:
            radial-gradient(ellipse at 50% 0%, rgba(255,255,255,0.7), transparent 60%),
            linear-gradient(160deg, #f4f7fb 0%, #e6ecf4 100%);
          display: flex; align-items: center; justify-content: center;
        }
        .compare__card-stripe {
          position: absolute; top: 0; left: 0; right: 0; height: 4px;
          background: var(--accent, var(--vf-blue-500));
        }
        .compare__card-car {
          width: 70%; max-width: 220px; aspect-ratio: 16 / 7;
          background: linear-gradient(135deg, var(--accent, var(--vf-blue-500)) 0%, rgba(7, 21, 46, 0.85) 100%);
          border-radius: 38% 38% 18% 18% / 60% 60% 12% 12%;
          display: flex; align-items: center; justify-content: center;
          color: rgba(255,255,255,0.95); font-size: 64px; font-weight: var(--vf-weight-black);
          box-shadow: 0 24px 48px rgba(7, 29, 63, 0.22);
        }
        .compare__card-remove {
          position: absolute; top: 12px; right: 12px;
          width: 28px; height: 28px; border-radius: 50%;
          background: var(--vf-surface); border: 1px solid var(--vf-line);
          display: flex; align-items: center; justify-content: center;
          color: var(--vf-muted); font-size: 18px; cursor: pointer;
          transition: all var(--vf-dur-fast);
        }
        .compare__card-remove:hover { background: var(--vf-red-50); color: var(--vf-red-500); border-color: var(--vf-red-500); }
        .compare__card-body {
          padding: var(--vf-space-5); display: flex; flex-direction: column; gap: var(--vf-space-3);
        }
        .compare__card-body h3 { margin: 0; font-size: var(--vf-text-lg); font-weight: var(--vf-weight-bold); }
        .compare__variant {
          display: flex; flex-direction: column; gap: 4px;
          font-size: var(--vf-text-sm); font-weight: var(--vf-weight-semibold); color: var(--vf-muted);
        }
        .compare__variant select {
          padding: 10px 12px; border: 1px solid var(--vf-line);
          border-radius: var(--vf-radius-md); background: var(--vf-surface);
          color: var(--vf-ink); font-size: var(--vf-text-base);
        }
        .compare__price {
          display: flex; flex-direction: column; gap: 4px; padding-top: var(--vf-space-2);
          border-top: 1px solid var(--vf-line-soft);
        }
        .compare__price-label { font-size: var(--vf-text-xs); color: var(--vf-muted); text-transform: uppercase; letter-spacing: var(--vf-tracking-wide); }
        .compare__price-value {
          font-size: var(--vf-text-xl); font-weight: var(--vf-weight-bold);
          background: linear-gradient(135deg, var(--vf-navy-800), var(--vf-blue-600));
          -webkit-background-clip: text; background-clip: text; color: transparent;
        }
        .compare__add { display: block; }
        .compare__add-card {
          display: flex; flex-direction: column; align-items: center; justify-content: center;
          min-height: 280px; text-align: center; color: var(--vf-muted);
          border-style: dashed; border-width: 2px;
        }
        .compare__add-icon {
          width: 64px; height: 64px; border-radius: 50%;
          background: var(--vf-blue-50); color: var(--vf-blue-500);
          display: flex; align-items: center; justify-content: center;
          font-size: 32px; font-weight: 200; margin-bottom: var(--vf-space-3);
        }
        .compare__tabs {
          display: flex; gap: 4px; padding: 4px;
          background: var(--vf-surface); border: 1px solid var(--vf-line);
          border-radius: var(--vf-radius-full); align-self: flex-start;
        }
        .compare__tab {
          padding: 10px 18px; border-radius: var(--vf-radius-full);
          font-size: var(--vf-text-sm); font-weight: var(--vf-weight-semibold);
          color: var(--vf-muted); background: transparent; cursor: pointer;
          transition: all var(--vf-dur-fast);
        }
        .compare__tab:hover { color: var(--vf-ink); }
        .compare__tab.is-active {
          background: var(--vf-navy-800); color: #fff;
          box-shadow: 0 4px 12px rgba(7, 29, 63, 0.18);
        }
        .compare__spec-card { overflow-x: auto; }
        .compare__spec-table {
          width: 100%; border-collapse: collapse; min-width: 600px;
        }
        .compare__spec-table tr { border-bottom: 1px solid var(--vf-line-soft); }
        .compare__spec-table th {
          text-align: left; padding: var(--vf-space-4) var(--vf-space-5);
          font-size: var(--vf-text-sm); font-weight: var(--vf-weight-semibold);
          color: var(--vf-muted); width: 200px;
        }
        .compare__spec-table td {
          padding: var(--vf-space-4) var(--vf-space-5);
          font-size: var(--vf-text-base); color: var(--vf-ink); font-weight: var(--vf-weight-semibold);
        }
        .compare__spec-table td.is-better {
          background: linear-gradient(180deg, var(--vf-green-50) 0%, transparent 100%);
          color: var(--vf-green-500);
          display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
        }
        .compare__check { color: var(--vf-green-500); font-weight: 800; font-size: var(--vf-text-lg); }
        .compare__dash { color: var(--vf-muted-soft); }
        .compare__insight {
          display: flex; align-items: center; gap: var(--vf-space-4);
        }
        @media (max-width: 640px) {
          .compare__insight { flex-direction: column; text-align: center; }
        }
        .compare__insight-icon {
          width: 48px; height: 48px; border-radius: var(--vf-radius-lg);
          background: linear-gradient(135deg, var(--vf-blue-500), var(--vf-blue-700));
          color: #fff; display: flex; align-items: center; justify-content: center;
          font-size: 24px; box-shadow: 0 8px 24px rgba(20, 108, 255, 0.35);
          flex-shrink: 0;
        }
        .compare__insight-body { flex: 1; }
        .compare__insight-body h4 { margin: 0; font-size: var(--vf-text-md); font-weight: var(--vf-weight-bold); }
        .compare__insight-body p { margin: 4px 0 0; font-size: var(--vf-text-sm); color: var(--vf-muted); }
        .compare__nav { display: flex; justify-content: space-between; gap: var(--vf-space-3); flex-wrap: wrap; }
      `}</style>
    </div>
  );
};
