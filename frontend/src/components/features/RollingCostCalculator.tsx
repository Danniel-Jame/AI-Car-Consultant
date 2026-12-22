import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { calculateRollingCost, ROLLING_SOURCES, type PlateRegion } from '../../lib/rollingCost';
import { toUILang } from '../../lib/format';

const money = (value: number, lang: 'vi' | 'en' = 'vi') =>
  `${Math.round(value).toLocaleString(lang === 'en' ? 'en-US' : 'vi-VN')} ₫`;

export function RollingCostCalculator({ priceVnd, seats }: { priceVnd: number; seats: number }) {
  const { t, i18n } = useTranslation();
  const lang = toUILang(i18n.language);
  const [region, setRegion] = useState<PlateRegion>('zone1');
  const result = calculateRollingCost({ priceVnd, seats, region });
  const scheduleExpired = new Date() > new Date('2030-12-31T23:59:59+07:00');

  return (
    <section className="rolling-cost" aria-label="Ước tính chi phí lăn bánh">
      <div className="rolling-cost__intro">
        <span className="rolling-cost__eyebrow">DỰ TOÁN BAN ĐẦU</span>
        <h3>Chi phí lăn bánh</h3>
        <p>Xe điện mới · đăng ký lần đầu · sử dụng cá nhân · {t('catalog.seatsExact', { v: seats })}</p>
      </div>
      <label className="rolling-cost__field">
        <span>Nơi đăng ký biển số</span>
        <select value={region} onChange={(event) => setRegion(event.target.value as PlateRegion)}>
          <option value="zone1">Hà Nội / TP. Hồ Chí Minh (trừ đặc khu)</option>
          <option value="zone2">Tỉnh, thành khác hoặc đặc khu thuộc khu vực I</option>
        </select>
      </label>
      {scheduleExpired ? (
        <p role="alert" className="rolling-cost__alert">Mức trước bạ 0% đã hết thời hạn 31/12/2030. Cần cập nhật biểu phí trước khi tính.</p>
      ) : !result ? (
        <p role="status" className="rolling-cost__alert">Dữ liệu xe này chưa đủ điều kiện tính: cần giá hợp lệ và xe chở người từ 2 đến 9 chỗ.</p>
      ) : (
        <div className="rolling-cost__result" aria-live="polite" key={region} style={{ animation: 'tco-in 300ms cubic-bezier(0.22, 1, 0.36, 1)' }}>
          <div className="rolling-cost__row"><span>{t('tco.carPrice')}</span><strong>{money(result.priceVnd, lang)}</strong></div>
          <div className="rolling-cost__row"><span>Lệ phí trước bạ lần đầu · 0%</span><strong>{money(result.registrationVnd, lang)}</strong></div>
          <div className="rolling-cost__row"><span>Đăng ký, cấp biển số</span><strong>{money(result.platesVnd, lang)}</strong></div>
          <div className="rolling-cost__row"><span>Phí sử dụng đường bộ · 12 tháng</span><strong>{money(result.roadYearVnd, lang)}</strong></div>
          <div className="rolling-cost__row"><span>Bảo hiểm TNDS bắt buộc · 12 tháng, gồm VAT 10%</span><strong>{money(result.liabilityInsuranceYearVnd, lang)}</strong></div>
          <div className="rolling-cost__row"><span>Lệ phí cấp tem & hồ sơ · miễn kiểm định lần đầu</span><strong>{money(result.inspectionVnd, lang)}</strong></div>
          <div className="rolling-cost__row rolling-cost__row--fees"><span>Các khoản phí đã tính</span><strong>{money(result.knownFeesVnd, lang)}</strong></div>
          <div className="rolling-cost__total"><span>Tạm tính lăn bánh</span><strong>{money(result.knownTotalVnd, lang)}</strong></div>
          <p className="rolling-cost__caveat">Chưa gồm lựa chọn màu sơn nâng cao, phụ kiện, bảo hiểm thân vỏ tự nguyện và ưu đãi riêng tại đại lý.</p>
        </div>
      )}
      <details className="rolling-cost__sources">
        <summary>Biểu phí và căn cứ áp dụng · kiểm tra 01/10/2026</summary>
        <ul>
          <li><a href={ROLLING_SOURCES.registrationExtension} target="_blank" rel="noreferrer">Nghị định 51/2025 & 202/2026 — trước bạ xe điện 0% đến 31/12/2030</a></li>
          <li><a href={ROLLING_SOURCES.plates} target="_blank" rel="noreferrer">Thông tư 155/2025 — lệ phí đăng ký, cấp biển từ 01/01/2026</a></li>
          <li><a href={ROLLING_SOURCES.road} target="_blank" rel="noreferrer">Nghị định 364/2025 & 90/2023 — phí sử dụng đường bộ từ 01/01/2026</a></li>
          <li><a href={ROLLING_SOURCES.insurance} target="_blank" rel="noreferrer">Nghị định 67/2023 — biểu phí bảo hiểm TNDS bắt buộc</a> (<a href={ROLLING_SOURCES.insuranceAmendment} target="_blank" rel="noreferrer">sửa đổi 2026</a>)</li>
          <li><a href={ROLLING_SOURCES.inspection} target="_blank" rel="noreferrer">Thông tư 08/2023 & Thông tư 55/2022 — miễn kiểm định xe mới, cấp tem 90.000 ₫</a></li>
          <li><a href={ROLLING_SOURCES.vat} target="_blank" rel="noreferrer">Chính sách VAT 2026 — bảo hiểm không thuộc diện giảm xuống 8%</a></li>
        </ul>
      </details>
      <style>{`
        .rolling-cost { border: 1px solid var(--vf-line, #e5e7eb); border-radius: 18px; background: #fff; overflow: hidden; }
        .rolling-cost__intro { background: var(--v-surface-muted, #f4f4f5); color: var(--v-text, #0a0a0a); padding: 24px 26px 20px; border-bottom: 1px solid var(--vf-line, #e5e7eb); }
        .rolling-cost__eyebrow { font-size: 11px; font-weight: 800; letter-spacing: .16em; color: var(--v-text-muted, #52525b); }
        .rolling-cost__intro h3 { font-size: clamp(23px, 3vw, 34px); line-height: 1.1; margin: 8px 0; }
        .rolling-cost__intro p { margin: 0; color: var(--v-text-muted, #52525b); font-size: 13px; }
        .rolling-cost__field { display: grid; gap: 8px; margin: 24px 26px 12px; font-size: 13px; font-weight: 700; }
        .rolling-cost__field select { width: 100%; min-height: 48px; border: 1px solid #cbd5e1; border-radius: 10px; background: white; padding: 10px 12px; font: inherit; }
        .rolling-cost__result { padding: 4px 26px 20px; }
        .rolling-cost__row { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; padding: 11px 0; border-bottom: 1px solid #e8edf3; font-size: 13px; }
        .rolling-cost__row strong { white-space: nowrap; font-variant-numeric: tabular-nums; }
        .rolling-cost__row--fees { font-weight: 700; }
        .rolling-cost__total { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; padding: 20px 0 8px; font-weight: 800; }
        .rolling-cost__total strong { color: var(--v-text, #0a0a0a); font-size: clamp(20px, 3vw, 28px); white-space: nowrap; font-variant-numeric: tabular-nums; }
        .rolling-cost__caveat { color: #667386; font-size: 12px; line-height: 1.6; margin: 10px 0 0; }
        .rolling-cost__alert { margin: 20px 26px; color: #a33123; font-size: 13px; }
        .rolling-cost__sources { border-top: 1px solid #e8edf3; padding: 16px 26px 20px; font-size: 12px; }
        .rolling-cost__sources summary { cursor: pointer; font-weight: 700; }
        .rolling-cost__sources ul { margin: 12px 0 0; padding-left: 18px; line-height: 1.8; }
        .rolling-cost__sources a { color: #0b4d98; }
        @media (max-width: 520px) { .rolling-cost__row, .rolling-cost__total { flex-wrap: wrap; } }
      `}</style>
    </section>
  );
}
