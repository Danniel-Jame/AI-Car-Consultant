import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateRollingCost } from '../src/lib/rollingCost.ts';

test('Hà Nội, xe điện mới 4 chỗ: áp đúng phí khu vực I và bảo hiểm dưới 6 chỗ', () => {
  assert.deepEqual(calculateRollingCost({ priceVnd: 285_000_000, seats: 4, region: 'zone1' }), {
    priceVnd: 285_000_000,
    registrationVnd: 0,
    platesVnd: 14_000_000,
    roadYearVnd: 1_560_000,
    liabilityInsuranceYearVnd: 480_700,
    inspectionVnd: 90_000,
    knownFeesVnd: 16_130_700,
    knownTotalVnd: 301_130_700,
  });
});

test('khu vực II, xe 7 chỗ: áp đúng biển số và bảo hiểm 6–11 chỗ', () => {
  const result = calculateRollingCost({ priceVnd: 285_000_000, seats: 7, region: 'zone2' });
  assert.equal(result?.platesVnd, 140_000);
  assert.equal(result?.liabilityInsuranceYearVnd, 873_400);
  assert.equal(result?.inspectionVnd, 90_000);
  assert.equal(result?.knownTotalVnd, 287_663_400);
});

test('từ chối giá và phân hạng xe ngoài phạm vi đã đối chiếu', () => {
  assert.equal(calculateRollingCost({ priceVnd: 0, seats: 4, region: 'zone1' }), null);
  assert.equal(calculateRollingCost({ priceVnd: 285_000_000, seats: 12, region: 'zone1' }), null);
});
