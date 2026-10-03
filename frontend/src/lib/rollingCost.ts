/** First registration of a new, battery-electric passenger car, private use.
 * Statutory schedule checked 2026-10-01. Keep source URLs alongside each rate.
 */
export const ROLLING_SOURCES = {
  registration: 'https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-51-2025-nd-cp-44397.htm',
  plates: 'https://congbao.chinhphu.vn/van-ban/thong-tu-so-155-2025-tt-btc-468559.htm',
  road: 'https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-364-2025-nd-cp-468589.htm',
  insurance: 'https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-67-2023-nd-cp-40096.htm',
  insuranceAmendment: 'https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-220-2026-nd-cp-469840.htm',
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
  knownFeesVnd: number;
  knownTotalVnd: number;
}

export function calculateRollingCost(input: RollingCostInput): RollingCostResult | null {
  const { priceVnd, seats, region } = input;
  if (!Number.isFinite(priceVnd) || priceVnd <= 0 || !Number.isInteger(seats) || seats < 2 || seats > 9 ||
      (region !== 'zone1' && region !== 'zone2')) return null;

  // NĐ 51/2025: 0% first registration through 2027-02-28.
  const registrationVnd = 0;
  // TT 155/2025: first passenger-car registration, <= 9 seats.
  const platesVnd = region === 'zone1' ? 14_000_000 : 140_000;
  // NĐ 364/2025: private passenger cars, up to 8 passenger seats + driver.
  const roadYearVnd = 1_560_000;
  // NĐ 67/2023 Appendix I: private car <6 seats: 437k; 6–11: 794k,
  // exclusive of VAT. Insurance is excluded from the 2026 VAT reduction.
  const liabilityInsuranceYearVnd = Math.round((seats < 6 ? 437_000 : 794_000) * 1.1);
  const knownFeesVnd = registrationVnd + platesVnd + roadYearVnd + liabilityInsuranceYearVnd;
  return {
    priceVnd, registrationVnd, platesVnd, roadYearVnd,
    liabilityInsuranceYearVnd, knownFeesVnd,
    knownTotalVnd: priceVnd + knownFeesVnd,
  };
}
