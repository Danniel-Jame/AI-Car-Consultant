/** First registration of a new, battery-electric passenger car, private use.
 * Statutory schedule checked 2026-10-01. Keep source URLs alongside each rate.
 */
export const ROLLING_SOURCES = {
  registration: 'https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-51-2025-nd-cp-44397.htm',
  registrationExtension: 'https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-202-2026-nd-cp-469600.htm',
  plates: 'https://congbao.chinhphu.vn/van-ban/thong-tu-so-155-2025-tt-btc-468559.htm',
  road: 'https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-364-2025-nd-cp-468589.htm',
  insurance: 'https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-67-2023-nd-cp-40096.htm',
  insuranceAmendment: 'https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-220-2026-nd-cp-469840.htm',
  inspection: 'https://congbao.chinhphu.vn/van-ban/thong-tu-so-08-2023-tt-bgtvt-38379.htm',
  vat: 'https://xaydungchinhsach.chinhphu.vn/thong-qua-nghi-quyet-cua-quoc-hoi-ve-giam-thue-gia-tri-gia-tang-119250617102022144.htm',
} as const;

export type PlateRegion = 'zone1' | 'zone2';

export interface RollingCostInput {
  priceVnd: number;
  seats: number;
  region: PlateRegion;
}

export interface RollingCostResult {
  priceVnd: number;
  registrationVnd: number;
  platesVnd: number;
  roadYearVnd: number;
  liabilityInsuranceYearVnd: number;
  inspectionVnd: number;
  knownFeesVnd: number;
  knownTotalVnd: number;
}

export function calculateRollingCost(input: RollingCostInput): RollingCostResult | null {
  const { priceVnd, seats, region } = input;
  if (!Number.isFinite(priceVnd) || priceVnd <= 0 || !Number.isInteger(seats) || seats < 2 || seats > 9 ||
      (region !== 'zone1' && region !== 'zone2')) return null;

  // NĐ 51/2025 & NĐ 202/2026: 0% lệ phí trước bạ xe điện mới đến hết 31/12/2030.
  const registrationVnd = 0;
  // TT 155/2025: đăng ký, cấp biển số lần đầu xe con <= 9 chỗ (KV I: 14 triệu, KV II: 140k).
  const platesVnd = region === 'zone1' ? 14_000_000 : 140_000;
  // NĐ 90/2023 & NĐ 364/2025: phí sử dụng đường bộ xe cá nhân dưới 10 chỗ (130k/tháng * 12 tháng).
  const roadYearVnd = 1_560_000;
  // NĐ 67/2023 & NĐ 220/2026: bảo hiểm TNDS bắt buộc (xe <6 chỗ: 437k + 10% VAT; xe 6-9 chỗ: 794k + 10% VAT).
  const liabilityInsuranceYearVnd = Math.round((seats < 6 ? 437_000 : 794_000) * 1.1);
  // TT 08/2023/TT-BGTVT & TT 55/2022/TT-BTC: miễn kiểm định xe mới, cấp tem & lập hồ sơ phương tiện (40k + 50k).
  const inspectionVnd = 90_000;
  const knownFeesVnd = registrationVnd + platesVnd + roadYearVnd + liabilityInsuranceYearVnd + inspectionVnd;
  return {
    priceVnd, registrationVnd, platesVnd, roadYearVnd,
    liabilityInsuranceYearVnd, inspectionVnd, knownFeesVnd,
    knownTotalVnd: priceVnd + knownFeesVnd,
  };
}
