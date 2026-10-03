/**
 * TcoCalculator — ownership-cost estimator (no stepper).
 *
 * Backed by GET /api/v1/tco/calculate (no auth required). Every numeric
 * input is validated inline (Vietnamese messages) before any request:
 * NaN, Infinity, negatives and out-of-range values never reach the backend.
 * Unknown result fields render as unknown — never invented.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { useAsync } from 'react-use';
import { calculateTco, type TcoResult } from '../../api/tcoApi';
import { getVariant } from '../../api/catalogApi';
import { apiErrorMessage } from '../../lib/api';

interface Props {
  variantId: string;
  onDone?: (hasResult: boolean) => void;
}

const UNKNOWN = 'Chưa có thông tin';

const fmtVnd = (n: number) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(n);

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function str(v: unknown): string | null {
  return typeof v === 'string' && v !== '' ? v : null;
}

function toFinite(raw: string): number | null {
  if (raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/**
 * Backend TCO result with explicit OFFICIAL / ESTIMATE / ASSUMPTION labels.
 * Unknown fields render as unknown — never invented.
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
      {total !== null && (
        <div className="tco-calc__row tco-calc__row--primary">
          <span>{t('tco.totalAfter', { n: years })} <em>{t('tco.estimateTag')}</em></span>
          <strong>{fmt(total)}</strong>
        </div>
      )}
      {price !== null && (
        <div className="tco-calc__row">
          <span>{t('tco.carPrice')} {basis ? <em>({basis})</em> : null}</span>
          <strong>{fmt(price)}</strong>
        </div>
      )}
      <div className="tco-calc__row">
        <span>{t('tco.monthlyCharge')} <em>{t('tco.estimateTag')}</em></span>
        <strong>{monthly !== null ? fmt(monthly) : UNKNOWN}</strong>
      </div>
      {avg !== undefined && avg !== null && (
        <div className="tco-calc__row">
          <span>{t('tco.monthlyAvg')} <em>{t('tco.estimateTag')}</em></span>
          <strong>{fmt(avg)}</strong>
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

type Errors = Record<string, string>;

export const TcoCalculator = ({ variantId, onDone }: Props) => {
  const { t } = useTranslation();
  const [dailyKm, setDailyKm] = useState('');
  const [monthlyKm, setMonthlyKm] = useState('');
  const [priceKwh, setPriceKwh] = useState('');
  const [years, setYears] = useState('');
  // No invented defaults: blank means "not modeled" (charging-only estimate).
  // Every entered value is labeled as a user assumption in the result.
  const [insurance, setInsurance] = useState('');
  const [maintenance, setMaintenance] = useState('');
  const [resale, setResale] = useState('');
  const [consumption, setConsumption] = useState('');
  const [result, setResult] = useState<TcoResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});

  // Catalog-verified consumption makes the manual field truly optional;
  // otherwise the calculation rejects an empty value, so require it visibly.
  const variantDetail = useAsync(() => getVariant(variantId).catch(() => null), [variantId]);
  const catalogConsumption = (() => {
    const fact = variantDetail.value?.facts?.find((f) => f.attribute === 'energy_consumption_kwh_per_100km');
    const n = fact?.value_numeric == null ? null : Number(fact.value_numeric);
    return n !== null && Number.isFinite(n) && n > 0 ? n : null;
  })();

  function validate(): { ok: boolean; errors: Errors; parsed: Record<string, number> } {
    const next: Errors = {};
    const parsed: Record<string, number> = {};
    const range = (key: string, raw: string, min: number, max: number, opts?: { integer?: boolean; optional?: boolean }) => {
      if (raw.trim() === '' && opts?.optional) return;
      const n = toFinite(raw);
      if (n === null) {
        next[key] = t('tco.errNumber', { defaultValue: 'Vui lòng nhập một con số hợp lệ.' });
        return;
      }
      if (n < min || n > max) {
        next[key] = t('tco.errRange', { defaultValue: `Giá trị phải từ ${min} đến ${max}.`, min, max });
        return;
      }
      if (opts?.integer && !Number.isInteger(n)) {
        next[key] = t('tco.errInteger', { defaultValue: 'Vui lòng nhập số nguyên.' });
        return;
      }
      parsed[key] = n;
    };

    const monthly = toFinite(monthlyKm);
    if (monthlyKm.trim() !== '') {
      range('monthlyKm', monthlyKm, 30, 15000);
      if (monthly !== null && (monthly / 30 < 1 || monthly / 30 > 500)) {
        next['monthlyKm'] = t('tco.errRange', { defaultValue: 'Giá trị phải từ 30 đến 15000.', min: 30, max: 15000 });
      }
    } else {
      range('dailyKm', dailyKm, 1, 500);
    }
    range('priceKwh', priceKwh, 500, 10000);
    range('years', years, 1, 15, { integer: true });
    range('consumption', consumption, 5, 40, { optional: catalogConsumption !== null });
    if (consumption.trim() === '' && catalogConsumption === null) {
      next['consumption'] = t('tco.errConsumptionRequired', {
        defaultValue: 'Catalog chưa có mức tiêu thụ của xe này — vui lòng nhập để tính.',
      });
    }
    range('insurance', insurance, 0, 1000000000, { optional: true });
    range('maintenance', maintenance, 0, 1000000000, { optional: true });
    range('resale', resale, 0, 10000000000, { optional: true });
    return { ok: Object.keys(next).length === 0, errors: next, parsed };
  }

  const run = async () => {
    setLoading(true);
    setError(null);
    const check = validate();
    setErrors(check.errors);
    if (!check.ok) {
      setLoading(false);
      requestAnimationFrame(() => {
        const first = document.querySelector('.tco-calc__grid label.has-error input');
        if (first instanceof HTMLElement) {
          first.scrollIntoView({ behavior: 'smooth', block: 'center' });
          first.focus({ preventScroll: true });
        }
      });
      return;
    }
    try {
      const effectiveDaily = monthlyKm.trim() !== '' ? Number(monthlyKm) / 30 : check.parsed['dailyKm'];
      const r = await calculateTco({
        variant_id: variantId,
        daily_distance_km: effectiveDaily,
        electricity_price_vnd: check.parsed['priceKwh'],
        ownership_years: Math.trunc(check.parsed['years']),
        ...(insurance.trim() !== '' ? { annual_insurance_vnd: Math.trunc(check.parsed['insurance']) } : {}),
        ...(maintenance.trim() !== '' ? { annual_maintenance_vnd: Math.trunc(check.parsed['maintenance']) } : {}),
        ...(resale.trim() !== '' ? { resale_value_vnd: Math.trunc(check.parsed['resale']) } : {}),
        ...(consumption.trim() !== '' ? { assumed_kwh_per_100km: check.parsed['consumption'] } : {}),
      });
      setResult(r);
      onDone?.(true);
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const field = (key: string, label: React.ReactNode, control: React.ReactNode) => (
    <label className={errors[key] ? 'has-error' : undefined}>
      <span>{label}</span>
      {control}
      {errors[key] && <em role="alert" className="tco-calc__field-error">{errors[key]}</em>}
    </label>
  );

  const numInput = (key: string, value: string, set: (v: string) => void, extra?: React.InputHTMLAttributes<HTMLInputElement>) => (
    <input
      type="number"
      value={value}
      aria-invalid={errors[key] ? true : undefined}
      onChange={(e) => {
        set(e.target.value);
        setErrors((prev) => ({ ...prev, [key]: undefined as unknown as string }));
        setResult(null);
      }}
      {...extra}
    />
  );

  return (
    <div className="tco-calc">
      <header className="tco-calc__head">
        <span className="tco-calc__eyebrow">DỰ TOÁN SỬ DỤNG DÀI HẠN</span>
        <h3>{t('tco.calcTitle')}</h3>
        <p>{t('tco.calcSub')}</p>
      </header>

      <div className="tco-calc__body">
        <div className="tco-calc__inputs">
          <h4>{t('tco.usageTitle', { defaultValue: 'Chi phí sử dụng' })}</h4>
          <div className="tco-calc__grid">
        {field('dailyKm', <>{t('tco.dailyKm')} {monthlyKm.trim() === '' && <span aria-hidden="true">*</span>}</>, numInput('dailyKm', dailyKm, setDailyKm, { min: 1, max: 500, step: 5, 'aria-label': t('tco.dailyKm') as string, 'aria-required': monthlyKm.trim() === '' }))}
        {field('monthlyKm', <>{t('tco.monthlyKm', { defaultValue: 'Hoặc nhập quãng đường mỗi tháng (km)' })}</>, numInput('monthlyKm', monthlyKm, setMonthlyKm, { min: 30, max: 15000, placeholder: 'VD: 1.000' }))}
        {field('priceKwh', <>{t('tco.powerPrice')} <span aria-hidden="true">*</span></>, numInput('priceKwh', priceKwh, setPriceKwh, { min: 500, max: 10000, step: 100, required: true }))}
        {field('years', <>{t('tco.years')} <span aria-hidden="true">*</span></>, numInput('years', years, setYears, { min: 1, max: 15, step: 1, required: true }))}
        {field('insurance', <>{t('tco.insurance')} <em>({t('tco.userAssumption', { defaultValue: 'giả định của bạn — để trống nếu chưa có' })})</em></>, numInput('insurance', insurance, setInsurance, { min: 0, step: 500000, placeholder: t('tco.optionalPh', { defaultValue: 'Để trống = chưa mô hình hóa' }) as string }))}
        {field('maintenance', <>{t('tco.maintenance')} <em>({t('tco.userAssumption', { defaultValue: 'giả định của bạn — để trống nếu chưa có' })})</em></>, numInput('maintenance', maintenance, setMaintenance, { min: 0, step: 500000, placeholder: t('tco.optionalPh', { defaultValue: 'Để trống = chưa mô hình hóa' }) as string }))}
        {field('resale', <>{t('tco.resale')} <em>({t('tco.userAssumption', { defaultValue: 'giả định của bạn — để trống nếu chưa có' })})</em></>, numInput('resale', resale, setResale, {
          min: 0, step: 1000000,
          placeholder: t('tco.optionalPh', { defaultValue: 'Để trống nếu chưa muốn tính khoản này' }) as string,
        }))}
        {field('consumption', <>{t('tco.consumption', { defaultValue: 'Mức tiêu thụ (kWh/100km)' })}{catalogConsumption === null ? <span aria-hidden="true"> * · bắt buộc khi catalog thiếu thông số</span> : <em> · catalog: {catalogConsumption} · có thể thay đổi</em>}</>, numInput('consumption', consumption, setConsumption, { min: 5, max: 40, step: 0.1, placeholder: catalogConsumption === null ? 'Nhập theo thông số xe' : `${catalogConsumption} · có thể thay đổi`, 'aria-required': catalogConsumption === null }))}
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
              <TcoResultView result={result} years={Math.trunc(Number(years) || 5)} fmt={fmtVnd} />
              <p className="tco-calc__scope">
                {t('tco.assumptions', {
                  defaultValue: 'Giả định hiện tại: {{km}} km/ngày · {{price}} VND/kWh · {{yrs}} năm.',
                  km: monthlyKm.trim() !== '' ? `${monthlyKm} km/tháng` : dailyKm,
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
          border: 1px solid var(--vf-line, #e5e7eb);
          border-radius: 18px;
          background: #fff;
          overflow: hidden;
          font-size: 14px;
        }
        .tco-calc__eyebrow { font-size: 11px; font-weight: 800; letter-spacing: .16em; color: var(--v-text-muted, #52525b); }
        .tco-calc__head { background: var(--v-surface-muted, #f4f4f5); padding: 24px 26px 20px; border-bottom: 1px solid var(--vf-line, #e5e7eb); color: var(--v-text, #0a0a0a); }
        .tco-calc__head h3 { margin: 8px 0; font-size: clamp(23px, 3vw, 34px); line-height: 1.1; }
        .tco-calc__head p { margin: 0; color: var(--v-text-muted, #52525b); font-size: 13px; }
        .tco-calc__body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0; align-items: start; padding: 24px 26px 20px; }
        .tco-calc__inputs { background: transparent; border: 0; border-radius: 0; padding: 0; }
        .tco-calc__inputs h4 { margin: 0 0 12px; font-size: 15px; }
        .tco-calc__outputs { background: transparent; color: var(--vf-ink, #111); border: 0; border-top: 1px solid #e8edf3; border-radius: 0; padding: 16px 0 0; margin-top: 16px; min-height: 0; }
        .tco-calc__outputs .tco-calc__row { border-bottom: 1px solid #e8edf3; padding: 11px 0; }
        .tco-calc__outputs .tco-calc__row--primary { color: var(--vf-ink, #111); font-size: 20px; font-weight: 800; }
        .tco-calc__outputs .tco-calc__scope { color: var(--vf-muted, #6b7280); }
        .tco-calc__empty { color: var(--vf-muted, #6b7280); font-size: 13px; margin: 0; }
        .tco-calc__grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
          margin-bottom: 12px;
        }
        @media (max-width: 640px) { .tco-calc__grid { grid-template-columns: 1fr; } }
        .tco-calc__grid label { display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 650; color: var(--v-text, #0a0a0a); }
        .tco-calc__grid label.has-error input { border-color: #b42318; }
        .tco-calc__grid input {
          padding: 10px 12px;
          border: 1px solid #cbd5e1;
          border-radius: 10px;
          font-size: 14px;
          background: #fff;
          min-height: 48px;
          width: 100%;
          color: var(--v-text, #0a0a0a);
        }
        .tco-calc__field-error { color: #b42318; font-style: normal; font-size: 12px; font-weight: 600; }
        .tco-calc__btn {
          width: 100%;
          padding: 12px;
          background: var(--v-dark, #0b0b0c);
          color: #fff;
          border: none;
          border-radius: 999px;
          font-weight: 700;
          cursor: pointer;
        }
        .tco-calc__btn:disabled { opacity: 0.6; cursor: not-allowed; }
        .tco-calc__result { margin-top: 12px; display: flex; flex-direction: column; gap: 6px; }
        .tco-calc__row {
          display: flex; justify-content: space-between; align-items: baseline; gap: 16px;
          padding: 11px 0; border-bottom: 1px solid var(--vf-line-soft, #e5e7eb);
        }
        .tco-calc__row--primary { font-size: 16px; color: var(--vf-ink, #111); }
        .tco-calc__scope { font-size: 11px; color: var(--vf-muted, #6b7280); margin: 4px 0 0; }
        .tco-calc__error { color: #b91c1c; font-size: 13px; }
      `}</style>
    </div>
  );
};
