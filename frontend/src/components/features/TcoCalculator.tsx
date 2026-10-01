/**
 * TcoCalculator — public TCO (Total Cost of Ownership) widget.
 *
 * Lets end-users estimate monthly + 5-year ownership cost for any VinFast
 * variant. Backed by GET /api/v1/tco/calculate (no auth required).
 *
 * Designed to be embedded on the variant detail page (Mục 6).
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { calculateTco, type TcoResult } from '../../api/tcoApi';
import { apiErrorMessage } from '../../lib/api';

interface Props {
  variantId: string;
  defaultPriceVnd: number;
  onDone?: (hasResult: boolean) => void;
}

const fmtVnd = (n: number) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(n);

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function str(v: unknown): string | null {
  return typeof v === 'string' && v !== '' ? v : null;
}

/**
 * Backend TCO result with explicit OFFICIAL / ESTIMATE / ASSUMPTION labels.
 * Unknown fields render as Unknown — never invented.
 */
function TcoResultView({ result, years, fmt }: { result: TcoResult; years: number; fmt: (n: number) => string }) {
  const { t } = useTranslation();const monthly = num(result.monthly_charging_cost_vnd);
  const avg = num(result.average_monthly_tco_vnd);
  const total = num(result.total_ownership_cost_vnd);
  const price = num(result.purchase_price_vnd);
  const basis = str(result.purchase_price_basis);
  const estimate = result.estimate === true;
  const scope = str(result.scope);
  const missing = Array.isArray(result.missing_inputs_for_full_tco)
    ? (result.missing_inputs_for_full_tco as unknown[]).map(String)
    : [];
  return (
    <>
      {price !== null && (
        <div className="tco-calc__row">
          <span>{t('tco.carPrice')} {basis ? <em>({basis})</em> : null}</span>
          <strong>{fmt(price)}</strong>
        </div>
      )}
      <div className="tco-calc__row">
        <span>{t('tco.monthlyCharge')} <em>{t('tco.estimateTag')}</em></span>
        <strong>{monthly !== null ? fmt(monthly) : t('common.notAnnounced')}</strong>
      </div>
      {avg !== undefined && avg !== null && (
        <div className="tco-calc__row tco-calc__row--primary">
          <span>{t('tco.monthlyAvg')} <em>{t('tco.estimateTag')}</em></span>
          <strong>{fmt(avg)}</strong>
        </div>
      )}
      {total !== null && (
        <div className="tco-calc__row">
          <span>{t('tco.totalAfter', { n: years })} <em>{t('tco.estimateTag')}</em></span>
          <strong>{fmt(total)}</strong>
        </div>
      )}
      {estimate && <p className="tco-calc__scope">{t('tco.estimateNote')}</p>}
      {missing.length > 0 && (
        <p className="tco-calc__scope">{t('tco.missing', { v: missing.join(', ') })}</p>
      )}
      {scope && <p className="tco-calc__scope">{scope}</p>}
    </>
  );
}

export const TcoCalculator = ({ variantId, defaultPriceVnd, onDone }: Props) => {
  const { t } = useTranslation();
  const [dailyKm, setDailyKm] = useState(40);
  const [monthlyKm, setMonthlyKm] = useState('');
  const [priceKwh, setPriceKwh] = useState(3000);
  const [years, setYears] = useState(5);
  // No invented defaults: blank means "not modeled" (charging-only estimate).
  // Every entered value is labeled as a user assumption in the result.
  const [insurance, setInsurance] = useState('');
  const [maintenance, setMaintenance] = useState('');
  const [resale, setResale] = useState('');
  const [consumption, setConsumption] = useState('');
  const [result, setResult] = useState<TcoResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveDaily = monthlyKm ? Number(monthlyKm) / 30 : dailyKm;

  const run = async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await calculateTco({
        variant_id: variantId,
        daily_distance_km: effectiveDaily,
        electricity_price_vnd: priceKwh,
        ownership_years: years,
        ...(insurance !== '' ? { annual_insurance_vnd: Number(insurance) } : {}),
        ...(maintenance !== '' ? { annual_maintenance_vnd: Number(maintenance) } : {}),
        ...(resale !== '' ? { resale_value_vnd: Number(resale) } : {}),
        ...(consumption ? { assumed_kwh_per_100km: Number(consumption) } : {}),
      });
      setResult(r);
      onDone?.(true);
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="tco-calc">
      <header className="tco-calc__head">
        <h3>{t('tco.calcTitle')}</h3>
        <p>{t('tco.calcSub')}</p>
      </header>

      <div className="tco-calc__body">
        <div className="tco-calc__inputs">
          <div className="tco-calc__grid">
        <label>
          <span>{t('tco.dailyKm')}</span>
          <input
            type="range"
            min={5}
            max={300}
            step={5}
            value={dailyKm}
            onChange={(e) => { setDailyKm(Number(e.target.value) || 0); setMonthlyKm(''); }}
            aria-label={t('tco.dailyKm')}
          />
          <input
            type="number"
            min={1}
            max={500}
            value={dailyKm}
            onChange={(e) => { setDailyKm(Number(e.target.value) || 0); setMonthlyKm(''); }}
          />
        </label>
        <label>
          <span>{t('tco.monthlyKm', { defaultValue: 'Quãng đường mỗi tháng (km, thay cho nhập ngày)' })}</span>
          <input
            type="number"
            min={30}
            max={15000}
            placeholder="VD: 1000"
            value={monthlyKm}
            onChange={(e) => setMonthlyKm(e.target.value)}
          />
        </label>
        <label>
          <span>{t('tco.powerPrice')}</span>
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
          <span>{t('tco.years')}</span>
          <input
            type="range"
            min={1}
            max={10}
            step={1}
            value={years}
            onChange={(e) => setYears(Number(e.target.value) || 1)}
            aria-label={t('tco.years')}
          />
          <input
            type="number"
            min={1}
            max={15}
            value={years}
            onChange={(e) => setYears(Number(e.target.value) || 1)}
          />
        </label>
        <label>
          <span>{t('tco.insurance')} <em>({t('tco.userAssumption', { defaultValue: 'giả định của bạn — để trống nếu chưa có' })})</em></span>
          <input
            type="number"
            min={0}
            step={500_000}
            placeholder={t('tco.optionalPh', { defaultValue: 'Để trống = chưa mô hình hóa' })}
            value={insurance}
            onChange={(e) => setInsurance(e.target.value)}
          />
        </label>
        <label>
          <span>{t('tco.maintenance')} <em>({t('tco.userAssumption', { defaultValue: 'giả định của bạn — để trống nếu chưa có' })})</em></span>
          <input
            type="number"
            min={0}
            step={500_000}
            placeholder={t('tco.optionalPh', { defaultValue: 'Để trống = chưa mô hình hóa' })}
            value={maintenance}
            onChange={(e) => setMaintenance(e.target.value)}
          />
        </label>
        <label>
          <span>{t('tco.resale')} <em>({t('tco.userAssumption', { defaultValue: 'giả định của bạn — để trống nếu chưa có' })})</em></span>
          <input
            type="number"
            min={0}
            step={1_000_000}
            placeholder={t('tco.resaleHint', {
              defaultValue: 'VD: {{v}} (ước tính, không phải giá chính thức)',
              v: Math.round(defaultPriceVnd * 0.4),
            })}
            value={resale}
            onChange={(e) => setResale(e.target.value)}
          />
        </label>
        <label>
          <span>{t('tco.consumption')}</span>
          <input
            type="number"
            min={5}
            max={40}
            step={0.1}
            placeholder={t('tco.consumptionPh')}
            value={consumption}
            onChange={(e) => setConsumption(e.target.value)}
          />
        </label>
      </div>

          <button
            type="button"
            className="tco-calc__btn"
            onClick={run}
            disabled={loading}
          >
            {loading ? t('tco.calculating') : t('tco.calculate')}
          </button>

          {error && <p className="tco-calc__error">⚠️ {error}</p>}
        </div>

        <div className="tco-calc__outputs">
          {!result && !error && (
            <p className="tco-calc__empty">{t('tco.emptyHint', { defaultValue: 'Chọn xe và nhập số liệu, kết quả ước tính sẽ hiện tại đây.' })}</p>
          )}
          {result && !error && (
            <motion.div
              className="tco-calc__result"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <TcoResultView result={result} years={years} fmt={fmtVnd} />
              <p className="tco-calc__scope">
                {t('tco.assumptions', {
                  defaultValue: 'Giả định hiện tại: {{km}} km/ngày · {{price}} VND/kWh · {{yrs}} năm.',
                  km: monthlyKm ? `${monthlyKm} km/tháng` : dailyKm,
                  price: priceKwh,
                  yrs: years,
                })}
              </p>
              <p className="tco-calc__scope">
                {t('tco.financingNote', {
                  defaultValue: 'Chi phí trả góp chưa được mô hình hóa đầy đủ trong phiên bản hiện tại.',
                })}
              </p>
              <p className="tco-calc__scope">
                {t('tco.disclaimer', {
                  defaultValue: 'Các con số chỉ mang tính ước tính dựa trên dữ liệu và giả định hiện có.',
                })}
              </p>
            </motion.div>
          )}
        </div>
      </div>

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
        .tco-calc__body { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); gap: 20px; align-items: start; }
        @media (max-width: 720px) { .tco-calc__body { grid-template-columns: 1fr; } }
        .tco-calc__inputs { background: var(--v-surface-muted, #f4f4f5); border: 1px solid var(--vf-line, #e5e7eb); border-radius: 12px; padding: 16px; }
        .tco-calc__outputs { background: var(--v-dark, #0b0b0c); color: #fff; border-radius: 12px; padding: 20px; min-height: 280px; }
        .tco-calc__outputs .tco-calc__row { border-bottom: 1px dashed rgba(255,255,255,0.18); }
        .tco-calc__outputs .tco-calc__row--primary { color: #fff; }
        .tco-calc__outputs .tco-calc__scope { color: rgba(255,255,255,0.65); }
        .tco-calc__empty { color: rgba(255,255,255,0.7); font-size: 13px; margin: 0; }
        .tco-calc__grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 12px;
          margin-bottom: 12px;
        }
        .tco-calc__grid label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; }
        .tco-calc__grid input {
          padding: 6px 8px;
          border: 1px solid var(--vf-line, #d1d5db);
          border-radius: 6px;
          font-size: 13px;
        }
        .tco-calc__grid input[type="range"] { padding: 0; accent-color: var(--v-accent, #0a0a0a); }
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
