import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONTACT_TIME_SLOTS, TEST_DRIVE_SLOTS, timeSlotLabel } from '../src/lib/slots.ts';

test('stored time values render as normalized windows, never raw codes', () => {
  assert.equal(timeSlotLabel('morning'), 'Buổi sáng (8:00 – 12:00)');
  assert.equal(timeSlotLabel('MORNING'), 'Buổi sáng (8:00 – 12:00)');
  assert.equal(timeSlotLabel('15:30-17:30'), '15:30 – 17:30');
  assert.equal(timeSlotLabel('10:30'), '10:30 (sáng)');
  assert.equal(timeSlotLabel('18:05'), '18:05 (tối)');
  assert.equal(timeSlotLabel(null), null);
  for (const slot of [...CONTACT_TIME_SLOTS, ...TEST_DRIVE_SLOTS]) {
    assert.notEqual(timeSlotLabel(slot.code), slot.code === slot.label ? null : slot.code);
  }
});
