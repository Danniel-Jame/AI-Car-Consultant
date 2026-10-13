/**
 * Normalized time windows and lead metadata labels shared by the booking
 * forms and the staff portal (codes match src/models/lead_schemas.py).
 */
export const CONTACT_TIME_SLOTS: Array<{ code: string; label: string }> = [
  { code: 'morning', label: 'Buổi sáng (8:00 – 12:00)' },
  { code: 'afternoon', label: 'Buổi chiều (13:00 – 17:00)' },
  { code: 'evening', label: 'Buổi tối (17:00 – 20:00)' },
  { code: 'anytime', label: 'Bất kỳ lúc nào trong giờ làm việc' },
];

export const TEST_DRIVE_SLOTS: Array<{ code: string; label: string }> = [
  { code: '08:00-10:00', label: '08:00 – 10:00' },
  { code: '10:00-12:00', label: '10:00 – 12:00' },
  { code: '13:30-15:30', label: '13:30 – 15:30' },
  { code: '15:30-17:30', label: '15:30 – 17:30' },
  { code: '18:00-20:00', label: '18:00 – 20:00' },
];

const HHMM = /^(\d{1,2}):(\d{2})$/;

/** Human label for any stored time value: slot codes, legacy words, or HH:MM. */
export function timeSlotLabel(value?: string | null): string | null {
  if (!value) return null;
  const v = value.trim();
  const contact = CONTACT_TIME_SLOTS.find((s) => s.code === v.toLowerCase());
  if (contact) return contact.label;
  const drive = TEST_DRIVE_SLOTS.find((s) => s.code === v);
  if (drive) return drive.label;
  const hm = HHMM.exec(v);
  if (hm) {
    const hour = Number(hm[1]);
    const part = hour < 12 ? 'sáng' : hour < 17 ? 'chiều' : 'tối';
    return `${String(hour).padStart(2, '0')}:${hm[2]} (${part})`;
  }
  return v;
}

export const LEAD_SOURCE_LABELS: Record<string, string> = {
  test_drive: 'Đặt lịch lái thử',
  contact: 'Yêu cầu tư vấn',
  chat: 'Trợ lý AI',
};

export const ASSIGNMENT_REASON_LABELS: Record<string, string> = {
  showroom: 'Đội showroom khách chọn',
  city: 'Đội tư vấn cùng khu vực',
  global: 'Toàn bộ tư vấn viên',
  manual: 'Quản trị viên phân công',
  unassigned: 'Chưa phân bổ',
};

export const CITY_LABELS: Record<string, string> = { hcm: 'TP. Hồ Chí Minh', hn: 'Hà Nội' };
