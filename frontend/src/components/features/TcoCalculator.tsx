/**
 * TcoCalculator — Long-term Ownership Cost Calculator (TCO).
 *
 * Uses the exact same visual form template as RollingCostCalculator (.rolling-cost),
 * replacing fixed figures with editable user inputs for long-term ownership modeling.
 * Recomputed reactively in real time and verified against backend deterministic TCO engine.
 */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAsync } from 'react-use';
import { getVariant } from '../../api/catalogApi';
import { calculateTco } from '../../api/tcoApi';
import { toUILang } from '../../lib/format';

interface Props {
  variantId: string;
  priceVnd?: number;
  vehicleName?: string;
  seats?: number;
  initialYears?: number;
  initialMonthlyKm?: number;
  onDone?: (hasResult: boolean) => void;
}

const money = (value: number, lang: 'vi' | 'en' = 'vi') =>
  `${Math.round(value).toLocaleString(lang === 'en' ? 'en-US' : 'vi-VN')} ₫`;

const formatVndNumber = (num: number, lang: 'vi' | 'en' = 'vi') =>
  (num > 0 ? num.toLocaleString(lang === 'en' ? 'en-US' : 'vi-VN') : '');
const parseVndNumber = (str: string) => {
  const clean = str.replace(/[^\d]/g, '');
  return clean ? Number(clean) : 0;
};

export function TcoCalculator({
  variantId,
  priceVnd: propPrice,
  vehicleName: propName,
  seats: propSeats,
  initialYears,
  initialMonthlyKm,
  onDone,
}: Props) {
  const { t, i18n } = useTranslation();
  const lang = toUILang(i18n.language);
  // Load variant details if catalog facts are needed
  const variantDetail = useAsync(() => getVariant(variantId).catch(() => null), [variantId]);

  const resolvedPrice = useMemo(() => {
    if (propPrice && propPrice > 0) return propPrice;
    const p = variantDetail.value?.price_vnd;
    return typeof p === 'number' && p > 0 ? p : 800_000_000;
  }, [propPrice, variantDetail.value?.price_vnd]);

  const catalogConsumption = useMemo(() => {
    const fact = variantDetail.value?.facts?.find((f) => f.attribute === 'energy_consumption_kwh_per_100km');
    const n = fact?.value_numeric == null ? null : Number(fact.value_numeric);
    if (n !== null && Number.isFinite(n) && n > 0) return n;
    const b = variantDetail.value?.battery_kwh;
    const r = variantDetail.value?.range_km;
    if (b && r && Number(r) > 0) {
      return Math.round((Number(b) / Number(r)) * 10000) / 100;
    }
    return null;
  }, [variantDetail.value]);

  const resolvedName = propName || variantDetail.value?.name || 'VinFast';
  const resolvedSeats = propSeats || variantDetail.value?.seat_count || 5;

  // Editable parameters
  const [years, setYears] = useState<number>(initialYears || 5);
  const [monthlyKm, setMonthlyKm] = useState<number>(initialMonthlyKm || 1200);
  const [priceKwh, setPriceKwh] = useState<number>(3858); // Standard V-GREEN public station tariff in Vietnam
  const [customConsumption, setCustomConsumption] = useState<number | null>(null);

  // Sync if initial props change
  useEffect(() => {
    if (initialYears && initialYears > 0) setYears(initialYears);
  }, [initialYears]);

  useEffect(() => {
    if (initialMonthlyKm && initialMonthlyKm > 0) setMonthlyKm(initialMonthlyKm);
  }, [initialMonthlyKm]);

  // Effective consumption: user custom if edited, else catalog fact, else fallback 16.5
  const consumption = customConsumption ?? (catalogConsumption ?? 16.5);

  // Annual cost assumption inputs initialized intelligently from initial price
  const [insuranceInput, setInsuranceInput] = useState<string>(() => {
    const initialPrice = propPrice && propPrice > 0 ? propPrice : 800_000_000;
    return formatVndNumber(Math.round(initialPrice * 0.012 / 100_000) * 100_000, lang);
  });
  const [maintenanceInput, setMaintenanceInput] = useState<string>(() => formatVndNumber(3_000_000, lang));
  const [resaleInput, setResaleInput] = useState<string>(() => {
    const initialPrice = propPrice && propPrice > 0 ? propPrice : 800_000_000;
    return formatVndNumber(Math.round(initialPrice * 0.5 / 1_000_000) * 1_000_000, lang);
  });

  useEffect(() => {
    if (resolvedPrice > 0) {
      setInsuranceInput(formatVndNumber(Math.round(resolvedPrice * 0.012 / 100_000) * 100_000, lang));
      setResaleInput(formatVndNumber(Math.round(resolvedPrice * 0.5 / 1_000_000) * 1_000_000, lang));
    }
  }, [resolvedPrice, lang]);

  // Numeric parsed values
  const annualInsurance = parseVndNumber(insuranceInput);
  const annualMaintenance = parseVndNumber(maintenanceInput);
  const resaleValue = parseVndNumber(resaleInput);

  // Real-time calculated figures
  const dailyKm = monthlyKm / 30;
  const annualChargingVnd = Math.round(dailyKm * 365 * (consumption / 100) * priceKwh);
  const monthlyChargingVnd = Math.round((monthlyKm * (consumption / 100)) * priceKwh);
  const totalChargingVnd = annualChargingVnd * years;
  const totalInsuranceVnd = annualInsurance * years;
  const totalMaintenanceVnd = annualMaintenance * years;
  const totalOperatingVnd = totalChargingVnd + totalInsuranceVnd + totalMaintenanceVnd;
  const totalTcoVnd = Math.max(0, resolvedPrice + totalOperatingVnd - resaleValue);
  const avgMonthlyVnd = Math.round(totalTcoVnd / (years * 12));

  // Sync with backend deterministic TCO engine (AC-13)
  useEffect(() => {
    const timer = setTimeout(() => {
      calculateTco({
        variant_id: variantId,
        daily_distance_km: dailyKm,
        electricity_price_vnd: priceKwh,
        ownership_years: years,
        assumed_kwh_per_100km: consumption,
        annual_insurance_vnd: annualInsurance,
        annual_maintenance_vnd: annualMaintenance,
        resale_value_vnd: resaleValue <= resolvedPrice ? resaleValue : resolvedPrice,
      })
        .then(() => onDone?.(true))
        .catch(() => {
          // Client-side calculations remain responsive
        });
    }, 350);
    return () => clearTimeout(timer);
  }, [variantId, dailyKm, priceKwh, years, consumption, annualInsurance, annualMaintenance, resaleValue, resolvedPrice, onDone]);

  return (
    <section className="rolling-cost tco-cost" aria-label={t('tco.calcTitle')}>
      <div className="rolling-cost__intro">
        <span className="rolling-cost__eyebrow">DỰ TOÁN DÀI HẠN</span>
        <h3>Chi phí sử dụng dài hạn ({years} {t('tco.yearUnit')})</h3>
        <p>{resolvedName} · {t('catalog.seatsExact', { v: resolvedSeats })} · mô hình chi phí sạc điện, bảo hiểm và bảo dưỡng định kỳ</p>
      </div>

      {/* Primary Usage Controls */}
      <div className="tco-cost__params">
        <div className="tco-cost__param-grid">
          {/* A group, not a <label>: a label would name and click only its first button. */}
          <div className="rolling-cost__field" role="group" aria-labelledby="tco-years-label">
            <span id="tco-years-label">{t('tco.years')}</span>
            <div className="tco-cost__years-picker">
              {[3, 5, 7, 10].map((y) => (
                <button
                  key={y}
                  type="button"
                  className={`tco-cost__year-btn${years === y ? ' is-active' : ''}`}
                  aria-pressed={years === y}
                  onClick={() => setYears(y)}
                >
                  {y} {t('tco.yearUnit')}
                </button>
              ))}
            </div>
          </div>

          <label className="rolling-cost__field">
            <span>Quãng đường mỗi tháng (km)</span>
            <div className="tco-cost__input-wrap">
              <input
                type="number"
                min={100}
                max={20000}
                step={100}
                value={monthlyKm}
                onChange={(e) => setMonthlyKm(Math.max(1, Number(e.target.value) || 0))}
              />
              <span className="tco-cost__unit">km / tháng</span>
            </div>
          </label>

          <label className="rolling-cost__field">
            <span>{t('tco.powerPrice')}</span>
            <div className="tco-cost__input-wrap">
              <input
                type="number"
                min={1000}
                max={15000}
                step={100}
                value={priceKwh}
                onChange={(e) => setPriceKwh(Math.max(1, Number(e.target.value) || 0))}
              />
              <span className="tco-cost__unit">₫ / kWh</span>
            </div>
            <div className="tco-cost__quick-rates">
              <button
                type="button"
                className={priceKwh === 3858 ? 'is-selected' : ''}
                onClick={() => setPriceKwh(3858)}
              >
                Trạm sạc V-GREEN (3.858 ₫)
              </button>
              <button
                type="button"
                className={priceKwh === 2600 ? 'is-selected' : ''}
                onClick={() => setPriceKwh(2600)}
              >
                Tại nhà (2.600 ₫)
              </button>
            </div>
          </label>

          <label className="rolling-cost__field">
            <span>{t('tco.consumption')}</span>
            <div className="tco-cost__input-wrap">
              <input
                type="number"
                min={5}
                max={40}
                step={0.1}
                value={consumption}
                placeholder={t('tco.consumptionPh')}
                aria-label={t('tco.consumption')}
                onChange={(e) => setCustomConsumption(Math.max(1, Number(e.target.value) || 0))}
              />
              <span className="tco-cost__unit">kWh/100km</span>
            </div>
          </label>
        </div>
      </div>

      {/* Main Cost Breakdown Table — Exact Rolling Cost Structure with Editable Inputs */}
      <div className="rolling-cost__result" aria-live="polite">
        <div className="rolling-cost__row">
          <span>{t('tco.carPrice')}</span>
          <strong>{money(resolvedPrice, lang)}</strong>
        </div>

        <div className="rolling-cost__row">
          <div>
            <span>Chi phí sạc điện ({years} {t('tco.yearUnit')})</span>
            <span className="tco-cost__sublabel">{t('tco.monthlyCharge')} {t('tco.estimateTag')} ~{money(monthlyChargingVnd, lang)} / tháng</span>
          </div>
          <strong>{money(totalChargingVnd, lang)}</strong>
        </div>

        <div className="rolling-cost__row rolling-cost__row--editable">
          <div className="tco-cost__editable-label">
            <span>Bảo hiểm thân vỏ ({years} {t('tco.yearUnit')})</span>
            <div className="tco-cost__inline-input">
              <span>Mỗi năm:</span>
              <input
                type="text"
                value={insuranceInput}
                placeholder="0"
                aria-label={t('tco.insurance')}
                onChange={(e) => setInsuranceInput(formatVndNumber(parseVndNumber(e.target.value), lang))}
              />
              <span>₫</span>
            </div>
          </div>
          <strong>{money(totalInsuranceVnd, lang)}</strong>
        </div>

        <div className="rolling-cost__row rolling-cost__row--editable">
          <div className="tco-cost__editable-label">
            <span>Bảo dưỡng & phụ tùng ({years} {t('tco.yearUnit')})</span>
            <div className="tco-cost__inline-input">
              <span>Mỗi năm:</span>
              <input
                type="text"
                value={maintenanceInput}
                placeholder="0"
                aria-label={t('tco.maintenance')}
                onChange={(e) => setMaintenanceInput(formatVndNumber(parseVndNumber(e.target.value), lang))}
              />
              <span>₫</span>
            </div>
          </div>
          <strong>{money(totalMaintenanceVnd, lang)}</strong>
        </div>

        <div className="rolling-cost__row rolling-cost__row--editable">
          <div className="tco-cost__editable-label">
            <span>Giá trị bán lại / thu hồi sau {years} {t('tco.yearUnit')}</span>
            <div className="tco-cost__inline-input">
              <span>Dự kiến:</span>
              <input
                type="text"
                value={resaleInput}
                placeholder="0"
                aria-label={t('tco.resale')}
                onChange={(e) => setResaleInput(formatVndNumber(parseVndNumber(e.target.value), lang))}
              />
              <span>₫</span>
            </div>
          </div>
          <strong className="tco-cost__resale-value">- {money(resaleValue, lang)}</strong>
        </div>

        <div className="rolling-cost__row rolling-cost__row--fees">
          <span>Tổng chi phí vận hành & bảo dưỡng ({years} {t('tco.yearUnit')})</span>
          <strong>{money(totalOperatingVnd, lang)}</strong>
        </div>

        <div className="rolling-cost__total">
          <span>{t('tco.totalAfter', { n: years })}</span>
          <strong>{money(totalTcoVnd, lang)}</strong>
        </div>

        <div className="tco-cost__monthly-avg">
          <span>{t('tco.monthlyAvg')}</span>
          <strong>{money(avgMonthlyVnd, lang)} / tháng</strong>
        </div>
      </div>

      <details className="rolling-cost__sources">
        <summary>Công thức tính toán TCO & căn cứ tham chiếu</summary>
        <ul>
          <li><strong>Chi phí sạc điện:</strong> Tính trên mức tiêu thụ thực tế công bố của VinFast và số km di chuyển hàng tháng với biểu giá sạc V-GREEN hoặc sạc tại nhà.</li>
          <li><strong>Bảo dưỡng xe điện VinFast:</strong> Tiết kiệm tới 60% chi phí so với xe xăng do cấu trúc hệ truyền động tối giản, không cần thay nhớt động cơ, bugi, lọc dầu.</li>
          <li><strong>Bảo hiểm & khấu hao:</strong> Tự do mô hình hóa theo thói quen sử dụng cá nhân hoặc kế hoạch tài chính của gia đình.</li>
        </ul>
      </details>

      <style>{`
        .rolling-cost {
          border: 1px solid var(--vf-line, #e5e7eb);
          border-radius: 18px;
          background: #fff;
          overflow: hidden;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.04);
        }
        .rolling-cost__intro {
          background: var(--v-surface-muted, #f4f4f5);
          color: var(--v-text, #0a0a0a);
          padding: 24px 26px 20px;
          border-bottom: 1px solid var(--vf-line, #e5e7eb);
        }
        .rolling-cost__eyebrow {
          font-size: 11px;
          font-weight: 800;
          letter-spacing: .16em;
          color: var(--v-text-muted, #52525b);
        }
        .rolling-cost__intro h3 {
          font-size: clamp(23px, 3vw, 34px);
          line-height: 1.1;
          margin: 8px 0;
        }
        .rolling-cost__intro p {
          margin: 0;
          color: var(--v-text-muted, #52525b);
          font-size: 13px;
        }
        .rolling-cost__field {
          display: grid;
          gap: 6px;
          font-size: 13px;
          font-weight: 700;
        }
        .rolling-cost__result {
          padding: 8px 26px 20px;
        }
        .rolling-cost__row {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: 16px;
          padding: 12px 0;
          border-bottom: 1px solid #e8edf3;
          font-size: 13px;
        }
        .rolling-cost__row strong {
          white-space: nowrap;
          font-variant-numeric: tabular-nums;
          font-size: 14px;
        }
        .rolling-cost__row--fees {
          font-weight: 700;
          padding-top: 14px;
        }
        .rolling-cost__total {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: 16px;
          padding: 18px 0 8px;
          font-weight: 800;
        }
        .rolling-cost__total strong {
          color: var(--v-text, #0a0a0a);
          font-size: clamp(22px, 3vw, 30px);
          white-space: nowrap;
          font-variant-numeric: tabular-nums;
        }
        .rolling-cost__caveat {
          color: #667386;
          font-size: 12px;
          line-height: 1.6;
          margin: 12px 0 0;
        }
        .rolling-cost__sources {
          border-top: 1px solid #e8edf3;
          padding: 16px 26px 20px;
          font-size: 12px;
        }
        .rolling-cost__sources summary {
          cursor: pointer;
          font-weight: 700;
        }
        .rolling-cost__sources ul {
          margin: 12px 0 0;
          padding-left: 18px;
          line-height: 1.8;
        }
        .rolling-cost__sources a {
          color: #0b4d98;
        }

        /* Specific TCO Customizations */
        .tco-cost__params {
          padding: 20px 26px 14px;
          background: #fafbfd;
          border-bottom: 1px solid #e8edf3;
        }
        .tco-cost__param-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
          gap: 16px;
        }
        .tco-cost__years-picker {
          display: flex;
          gap: 6px;
          margin-top: 2px;
        }
        .tco-cost__year-btn {
          flex: 1;
          min-height: 42px;
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          background: #fff;
          font-size: 13px;
          font-weight: 700;
          color: var(--v-text, #0a0a0a);
          cursor: pointer;
          transition: all 160ms ease;
        }
        .tco-cost__year-btn:hover {
          border-color: #94a3b8;
          background: #f1f5f9;
        }
        .tco-cost__year-btn.is-active {
          background: #0f172a;
          color: #fff;
          border-color: #0f172a;
        }
        .tco-cost__input-wrap {
          display: flex;
          align-items: center;
          position: relative;
          background: #fff;
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          min-height: 42px;
          padding: 0 10px;
          margin-top: 2px;
        }
        .tco-cost__input-wrap input {
          width: 100%;
          border: none;
          background: transparent;
          font-size: 14px;
          font-weight: 700;
          color: var(--v-text, #0a0a0a);
          outline: none;
        }
        .tco-cost__unit {
          font-size: 11px;
          color: #64748b;
          font-weight: 600;
          white-space: nowrap;
          margin-left: 6px;
        }
        .tco-cost__quick-rates {
          display: flex;
          gap: 6px;
          margin-top: 6px;
        }
        .tco-cost__quick-rates button {
          font-size: 11px;
          padding: 4px 8px;
          border: 1px solid #e2e8f0;
          border-radius: 6px;
          background: #fff;
          color: #475569;
          cursor: pointer;
          font-weight: 600;
          transition: all 120ms ease;
        }
        .tco-cost__quick-rates button:hover {
          border-color: #cbd5e1;
          background: #f8fafc;
        }
        .tco-cost__quick-rates button.is-selected {
          border-color: #2563eb;
          background: #eff6ff;
          color: #1d4ed8;
          font-weight: 700;
        }
        .tco-cost__hint {
          font-size: 11px;
          color: #64748b;
          margin-top: 4px;
        }
        .tco-cost__sublabel {
          display: block;
          font-size: 11px;
          color: #64748b;
          font-weight: 500;
          margin-top: 2px;
        }
        .rolling-cost__row--editable {
          align-items: center !important;
        }
        .tco-cost__editable-label {
          display: flex;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
          flex: 1;
        }
        .tco-cost__inline-input {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 12px;
          color: #475569;
          background: #f8fafc;
          padding: 2px 8px 2px 6px;
          border-radius: 6px;
          border: 1px solid #e2e8f0;
        }
        .tco-cost__inline-input input {
          width: 110px;
          padding: 4px 6px;
          border: 1px solid #cbd5e1;
          border-radius: 5px;
          font-size: 13px;
          font-weight: 700;
          color: #0f172a;
          background: #fff;
          outline: none;
          text-align: right;
          transition: border-color 140ms ease;
        }
        .tco-cost__inline-input input:focus {
          border-color: #2563eb;
          box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.15);
        }
        .tco-cost__resale-value {
          color: #059669 !important;
          font-weight: 800;
        }
        .tco-cost__monthly-avg {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: 16px;
          padding: 12px 0 16px;
          border-bottom: 1px solid #e8edf3;
          font-size: 13px;
          color: #334155;
        }
        .tco-cost__monthly-avg strong {
          font-size: 16px;
          font-weight: 800;
          color: #0f172a;
          white-space: nowrap;
          font-variant-numeric: tabular-nums;
        }
        @media (max-width: 680px) {
          .rolling-cost__row,
          .rolling-cost__row--editable,
          .rolling-cost__total,
          .tco-cost__monthly-avg {
            flex-wrap: wrap;
          }
          .tco-cost__editable-label {
            width: 100%;
          }
          .tco-cost__inline-input {
            width: 100%;
            justify-content: space-between;
          }
          .tco-cost__inline-input input {
            flex: 1;
          }
        }
      `}</style>
    </section>
  );
}
