/**
 * Shared input validators — single authority for all customer-facing forms.
 * Mirrors backend `lead_schemas` limits (name ≤120, phone ≤30, email ≤160,
 * location ≤200, note ≤1000) plus the VN mobile rule: 10 national digits
 * (`0` + 9 digits, or `+84` + 9 digits). Security hygiene: trim, collapse
 * whitespace, strip control chars and `< >` to block trivial HTML injection.
 * Backend remains the final enforcer; these only give fast inline feedback.
 */

/** VN mobile: 0xxxxxxxxx (10 số) hoặc +84xxxxxxxxx. */
export const PHONE_RE = /^(0\d{9}|\+84\d{9})$/;

/** Pragmatic email check — backend does not impose a format, UI does. */
export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function normalizePhone(raw: string): string {
  return raw.replace(/[\s.\-()]/g, '');
}

export function isValidPhone(raw: string): boolean {
  return PHONE_RE.test(normalizePhone(raw));
}

export function isValidEmail(raw: string): boolean {
  const v = raw.trim().toLowerCase();
  if (v === '' || v.length > 160) return false;
  return EMAIL_RE.test(v);
}

/** Remove control chars + angle brackets, collapse inner whitespace. */
export function sanitizeText(raw: string, maxLength: number): string {
  return raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function validateName(raw: string): string | null {
  const v = sanitizeText(raw, 120);
  if (v.length < 2 || raw.trim().length > 80) return 'name';
  if (/[<>{}]/.test(raw)) return 'name';
  return null;
}

export function validatePhone(raw: string): string | null {
  if (!isValidPhone(raw)) return 'phone';
  return null;
}

export function validateEmailOptional(raw: string): string | null {
  if (raw.trim() === '') return null;
  if (!isValidEmail(raw)) return 'email';
  return null;
}

export function validateProvince(raw: string): string | null {
  const v = sanitizeText(raw, 120);
  if (v.length < 2 || v.length > 120) return 'province';
  return null;
}

export function validateAddressOptional(raw: string): string | null {
  const v = raw.trim();
  if (v === '') return null;
  if (v.length < 5 || v.length > 200) return 'address';
  return null;
}

export function validateNoteOptional(raw: string, max = 500): string | null {
  if (raw.trim().length > max) return 'note';
  return null;
}

export function validateUsername(raw: string): string | null {
  const v = raw.trim();
  if (v.length < 3 || v.length > 100) return 'username';
  if (/[<>]/.test(v)) return 'username';
  return null;
}

export function validatePassword(raw: string): string | null {
  if (raw.length < 6 || raw.length > 128) return 'password';
  return null;
}

/** New customer passwords: at least 8 characters (backend default), at most 72 bytes (bcrypt). */
export const NEW_PASSWORD_MIN = 8;
export function validateNewPassword(raw: string): string | null {
  if (raw.length < NEW_PASSWORD_MIN || new TextEncoder().encode(raw).length > 72) return 'password';
  return null;
}
