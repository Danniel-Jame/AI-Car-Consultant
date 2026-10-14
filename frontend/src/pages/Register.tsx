/**
 * Customer registration form (framed by CustomerAuth): contact data (pre-fills booking and consultation
 * forms later), password confirmation, then the login page — the user signs
 * in themselves and lands on the home page. The e-mail doubles as the sign-in
 * name (sent as `username`), so there is no separate username field.
 */
import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../store/authStore';
import { apiErrorMessage } from '../lib/api';
import {
  NEW_PASSWORD_MIN,
  isValidEmail,
  isValidPhone,
  normalizePhone,
  sanitizeText,
  validateName,
  validateNewPassword,
} from '../lib/validators';
import type { CityCode } from '../types/api';
import { AuthField, PasswordToggle } from './auth/AuthShell';

function passwordLevel(value: string): number {
  if (!value) return 0;
  let score = 0;
  if (value.length >= NEW_PASSWORD_MIN) score += 1;
  if (value.length >= 12) score += 1;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score += 1;
  if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) score += 1;
  return Math.max(1, Math.min(4, score));
}
const LEVEL_LABEL = ['', 'Yếu', 'Trung bình', 'Khá', 'Mạnh'];

/** `active`: the form is the visible pane of the shared auth card (only then may it take focus). */
export function RegisterForm({ active = true }: { active?: boolean }) {
  const { t } = useTranslation();
  const registerAsCustomer = useAuthStore((s) => s.registerAsCustomer);
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  const [form, setForm] = useState({ fullName: '', phone: '', email: '', city: '' as CityCode | '', password: '', confirm: '' });
  const [agree, setAgree] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const level = useMemo(() => passwordLevel(form.password), [form.password]);
  const confirmed = Boolean(form.confirm) && form.confirm === form.password && !validateNewPassword(form.password);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  function validate(): Record<string, string> {
    const errs: Record<string, string> = {};
    if (validateName(form.fullName)) errs.fullName = t('contact.errName');
    if (!isValidPhone(form.phone)) errs.phone = 'Số điện thoại di động Việt Nam (VD: 09xxxxxxxx).';
    if (!isValidEmail(form.email) || form.email.trim().length > 100) errs.email = t('contact.errEmail');
    if (validateNewPassword(form.password)) errs.password = `Mật khẩu cần ít nhất ${NEW_PASSWORD_MIN} ký tự.`;
    if (form.confirm !== form.password || !form.confirm) errs.confirm = 'Mật khẩu xác nhận không khớp.';
    if (!agree) errs.agree = 'Vui lòng đồng ý điều khoản để tiếp tục.';
    return errs;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    const errs = validate();
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setBusy(true);
    try {
      const email = form.email.trim().toLowerCase();
      await registerAsCustomer({
        username: email,
        password: form.password,
        password_confirm: form.confirm,
        full_name: sanitizeText(form.fullName, 80),
        phone: normalizePhone(form.phone),
        email,
        city: form.city || null,
      });
      navigate('/login', { replace: true, state: { registered: true, identifier: email, from } });
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
      <form className="auth__form" onSubmit={onSubmit} noValidate>
        <div className="auth__row">
          <AuthField id="reg-name" label="Họ và tên" value={form.fullName} onChange={set('fullName')} autoComplete="name" maxLength={80} error={fieldErrors.fullName} autoFocus={active} />
          <AuthField id="reg-phone" label="Số điện thoại" value={form.phone} onChange={set('phone')} autoComplete="tel" inputMode="tel" placeholder="09xxxxxxxx" maxLength={14} error={fieldErrors.phone} />
        </div>
        <div className="auth__row">
          <AuthField id="reg-email" label="Email" type="email" value={form.email} onChange={set('email')} autoComplete="email" inputMode="email" maxLength={100} error={fieldErrors.email} />
          <div className="auth-field">
            <label htmlFor="reg-city">Khu vực của bạn</label>
            <select id="reg-city" className="auth-select" value={form.city} onChange={set('city')} aria-describedby="reg-city-hint">
              <option value="">Chưa chọn</option>
              <option value="hcm">TP. Hồ Chí Minh</option>
              <option value="hn">Hà Nội</option>
            </select>
            <small id="reg-city-hint" className="sr-only">Dùng để chuyển yêu cầu tới showroom gần bạn nhất.</small>
          </div>
        </div>
        <div className="auth__row">
          <AuthField
            id="reg-password"
            label="Mật khẩu"
            type={showPassword ? 'text' : 'password'}
            value={form.password}
            onChange={set('password')}
            autoComplete="new-password"
            maxLength={72}
            error={fieldErrors.password}
            trailing={<>
              <PasswordToggle visible={showPassword} onToggle={() => setShowPassword((v) => !v)} />
              {form.password && <div className="auth-strength" data-level={level} aria-hidden="true"><span /><span /><span /><span /></div>}
            </>}
          />
          <AuthField
            id="reg-confirm"
            label="Nhập lại mật khẩu"
            type={showPassword ? 'text' : 'password'}
            value={form.confirm}
            onChange={set('confirm')}
            autoComplete="new-password"
            maxLength={72}
            error={fieldErrors.confirm}
            valid={confirmed}
            trailing={confirmed ? (
              <span className="auth-field__ok" role="img" aria-label="Mật khẩu khớp">
                <svg viewBox="0 0 20 20" width="18" height="18" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="currentColor" /><path d="M6 10.4l2.6 2.6L14 7.6" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </span>
            ) : undefined}
          />
        </div>
        <p className="sr-only" aria-live="polite">{form.password ? `Độ mạnh mật khẩu: ${LEVEL_LABEL[level]}` : ''}</p>
        <label className="auth__check">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} aria-invalid={fieldErrors.agree ? true : undefined} />
          <span>Tôi đồng ý để VinFast lưu và dùng thông tin liên hệ để tư vấn, lái thử.</span>
        </label>
        {fieldErrors.agree && <em className="auth__notice auth__notice--error" role="alert" style={{ fontStyle: 'normal' }}>{fieldErrors.agree}</em>}
        {error && <p className="auth__notice auth__notice--error" role="alert">{error}</p>}
        <button type="submit" className="auth__submit" disabled={busy}>
          {busy ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}
          {!busy && <span className="auth__submit-arrow" aria-hidden="true">→</span>}
        </button>
      </form>
  );
}
