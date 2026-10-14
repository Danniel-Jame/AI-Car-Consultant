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

/** Local calendar date as YYYY-MM-DD (what an <input type="date"> holds). */
export function localISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Minutes after midnight when a test-drive slot starts ("13:30-15:30" -> 810); null for anything else. */
export function slotStartMinutes(code: string): number | null {
  if (!TEST_DRIVE_SLOTS.some((s) => s.code === code)) return null;
  const hm = HHMM.exec(code.split('-')[0]);
  return hm ? Number(hm[1]) * 60 + Number(hm[2]) : null;
}

/**
 * A slot that has already started cannot be booked: every slot on a past day,
 * and on today the ones whose start time is now or earlier. The backend
 * applies the same rule on the showroom clock (lead_schemas.TestDriveCreate).
 */
export function isSlotPast(code: string, dateISO: string, now: Date): boolean {
  const today = localISODate(now);
  if (dateISO !== today) return dateISO < today;
  const start = slotStartMinutes(code);
  return start != null && start <= now.getHours() * 60 + now.getMinutes();
}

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

type TFn = (key: string, opts?: Record<string, unknown>) => string;

/** i18n-aware contact-slot label — prefers `slots.*`, falls back to Vietnamese. */
export function contactSlotT(code: string, t: TFn): string {
  const found = CONTACT_TIME_SLOTS.find((s) => s.code === code.toLowerCase());
  return t(`slots.${code.toLowerCase()}`, { defaultValue: found?.label ?? code });
}

/** i18n-aware time-slot label for any stored value (contact codes, drive codes, HH:MM). */
export function timeSlotLabelT(value: string | null | undefined, t: TFn, lang: 'vi' | 'en' = 'vi'): string | null {
  if (!value) return null;
  const v = value.trim();
  const contact = CONTACT_TIME_SLOTS.find((s) => s.code === v.toLowerCase());
  if (contact) return contactSlotT(v, t);
  const drive = TEST_DRIVE_SLOTS.find((s) => s.code === v);
  if (drive) return drive.label;
  const hm = HHMM.exec(v);
  if (hm) {
    const hour = Number(hm[1]);
    if (lang === 'en') {
      const suffix = hour < 12 ? 'AM' : 'PM';
      return `${String(hour).padStart(2, '0')}:${hm[2]} ${suffix}`;
    }
    const part = t(`slots.${hour < 12 ? 'am' : hour < 17 ? 'pm' : 'night'}`, {
      defaultValue: hour < 12 ? 'sáng' : hour < 17 ? 'chiều' : 'tối',
    });
    return `${String(hour).padStart(2, '0')}:${hm[2]} (${part})`;
  }
  return v;
}

/** i18n-aware lead-source label — prefers `source.*`. */
export function leadSourceT(code: string | null | undefined, t: TFn): string {
  if (!code) return '';
  return t(`source.${code}`, { defaultValue: LEAD_SOURCE_LABELS[code] ?? code });
}

/** i18n-aware assignment-reason label — prefers `assignment.*`. */
export function assignmentReasonT(code: string | null | undefined, t: TFn): string {
  if (!code) return '';
  return t(`assignment.${code}`, { defaultValue: ASSIGNMENT_REASON_LABELS[code] ?? code });
}

/** i18n-aware city label — prefers `city.*`. */
export function cityLabelT(code: string | null | undefined, t: TFn): string {
  if (!code) return '';
  return t(`city.${code}`, { defaultValue: CITY_LABELS[code] ?? code });
}

/** Lead origin. "chat": Vera (the chat assistant) created it in the conversation; "chat_form": the customer sent a form from the chat. */
export const LEAD_SOURCE_LABELS: Record<string, string> = {
  test_drive: 'Đặt lịch lái thử',
  contact: 'Yêu cầu tư vấn',
  chat: 'Vera',
  chat_form: 'Form gửi từ chat',
};

export const ASSIGNMENT_REASON_LABELS: Record<string, string> = {
  showroom: 'Đội showroom khách chọn',
  city: 'Đội tư vấn cùng khu vực',
  global: 'Toàn bộ tư vấn viên',
  manual: 'Quản trị viên phân công',
  unassigned: 'Chưa phân bổ',
};

export const CITY_LABELS: Record<string, string> = { hcm: 'TP. Hồ Chí Minh', hn: 'Hà Nội' };
