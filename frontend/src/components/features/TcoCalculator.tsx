/**
 * TcoCalculator — public TCO (Total Cost of Ownership) widget.
 *
 * Lets end-users estimate monthly + 5-year ownership cost for any VinFast
 * variant. Backed by GET /api/v1/tco/calculate (no auth required).
 *
 * Designed to be embedded on the variant detail page (Mục 6).
 */
import { useState } from 'react';
import { motion } from 'framer-motion';
import { calculateTco, type TcoResponse } from '../../api/tcoApi';

interface Props {
  variantId: string;
  defaultPriceVnd: number;
}

const fmtVnd = (n: number) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(n);

export const TcoCalculator = ({ variantId, defaultPriceVnd }: Props) => {
  const [dailyKm, setDailyKm] = useState(40);
  const [priceKwh, setPriceKwh] = useState(3000);
  const [years, setYears] = useState(5);
  const [insurance, setInsurance] = useState(15_000_000);
  const [maintenance, setMaintenance] = useState(5_000_000);
  const [resale, setResale] = useState(Math.round(defaultPriceVnd * 0.4));
  const [result, setResult] = useState<TcoResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await calculateTco({
        variant_id: variantId,
        daily_distance_km: dailyKm,
        electricity_price_vnd: priceKwh,
        ownership_years: years,
        annual_insurance_vnd: insurance,
        annual_maintenance_vnd: maintenance,
        resale_value_vnd: resale,
      });
      setResult(r);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="tco-calc">
      <header className="tco-calc__head">
        <h3>💰 Ước tính chi phí sở hữu</h3>
        <p>Tính theo quãng đường và chi phí điện thực tế của bạn.</p>
      </header>

      <div className="tco-calc__grid">
        <label>
          <span>Quãng đường/ngày (km)</span>
          <input
            type="number"
            min={1}
            max={500}
            value={dailyKm}
            onChange={(e) => setDailyKm(Number(e.target.value) || 0)}
          />
        </label>
        <label>
          <span>Giá điện (VND/kWh)</span>
          <input
            type="number"
            min={500}
            max={10000}
            step={100}
            value={priceKwh}
            onChange={(e) => setPriceKwh(Number(e.target.value) || 0)}
          />
        </label>
        <label>
          <span>Thời gian sở hữu (năm)</span>
          <input
            type="number"
            min={1}
            max={15}
            value={years}
            onChange={(e) => setYears(Number(e.target.value) || 1)}
          />
        </label>
        <label>
          <span>Bảo hiểm/năm (VND)</span>
          <input
            type="number"
            min={0}
            step={500_000}
            value={insurance}
            onChange={(e) => setInsurance(Number(e.target.value) || 0)}
          />
        </label>
        <label>
          <span>Bảo dưỡng/năm (VND)</span>
          <input
            type="number"
            min={0}
            step={500_000}
            value={maintenance}
            onChange={(e) => setMaintenance(Number(e.target.value) || 0)}
          />
        </label>
        <label>
          <span>Giá bán lại ước tính (VND)</span>
          <input
            type="number"
            min={0}
            step={1_000_000}
            value={resale}
            onChange={(e) => setResale(Number(e.target.value) || 0)}
          />
        </label>
      </div>

      <button
        type="button"
        className="tco-calc__btn"
        onClick={run}
        disabled={loading}
      >
        {loading ? 'Đang tính…' : 'Tính chi phí'}
      </button>

      {error && <p className="tco-calc__error">⚠️ {error}</p>}

      {result && !error && (
        <motion.div
          className="tco-calc__result"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
        >
          {result.error ? (
            <p className="tco-calc__error">⚠️ {result.error}</p>
          ) : (
            <>
              <div className="tco-calc__row">
                <span>Chi phí sạc mỗi tháng</span>
                <strong>{fmtVnd(result.monthly_charging_cost_vnd)}</strong>
              </div>
              {result.average_monthly_tco_vnd !== undefined && (
                <div className="tco-calc__row tco-calc__row--primary">
                  <span>Tổng chi phí sở hữu trung bình/tháng</span>
                  <strong>{fmtVnd(result.average_monthly_tco_vnd)}</strong>
                </div>
              )}
              {result.total_ownership_cost_vnd !== undefined && (
                <div className="tco-calc__row">
                  <span>Tổng chi phí sau {years} năm</span>
                  <strong>{fmtVnd(result.total_ownership_cost_vnd)}</strong>
                </div>
              )}
              <p className="tco-calc__scope">{result.scope}</p>
            </>
          )}
        </motion.div>
      )}

      <style>{`
        .tco-calc {
          background: var(--vf-surface, #fff);
          border: 1px solid var(--vf-line, #e5e7eb);
          border-radius: 12px;
          padding: 20px;
          font-size: 14px;
        }
        .tco-calc__head h3 { margin: 0 0 4px; font-size: 16px; }
        .tco-calc__head p { margin: 0 0 16px; color: var(--vf-muted, #6b7280); font-size: 13px; }
        .tco-calc__grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
          gap: 10px;
          margin-bottom: 12px;
        }
        .tco-calc__grid label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; }
        .tco-calc__grid input {
          padding: 6px 8px;
          border: 1px solid var(--vf-line, #d1d5db);
          border-radius: 6px;
          font-size: 13px;
        }
        .tco-calc__btn {
          width: 100%;
          padding: 8px;
          background: var(--vf-blue-500, #146cff);
          color: #fff;
          border: none;
          border-radius: 6px;
          font-weight: 600;
          cursor: pointer;
        }
        .tco-calc__btn:disabled { opacity: 0.6; cursor: not-allowed; }
        .tco-calc__result { margin-top: 12px; display: flex; flex-direction: column; gap: 6px; }
        .tco-calc__row {
          display: flex; justify-content: space-between;
          padding: 6px 0; border-bottom: 1px dashed var(--vf-line-soft, #e5e7eb);
        }
        .tco-calc__row--primary { font-size: 16px; color: var(--vf-blue-700, #0a3a8c); }
        .tco-calc__scope { font-size: 11px; color: var(--vf-muted, #6b7280); margin: 4px 0 0; }
        .tco-calc__error { color: #b91c1c; font-size: 13px; }
      `}</style>
    </div>
  );
};
