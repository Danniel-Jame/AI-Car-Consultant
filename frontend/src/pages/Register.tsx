/**
 * Customer registration: contact data (pre-fills booking and consultation
 * forms later), password confirmation, then the login page — the user signs
 * in themselves and lands on the home page.
 */
import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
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
  validateUsername,
} from '../lib/validators';
import type { CityCode } from '../types/api';
import { AuthField, AuthShell, PasswordToggle } from './auth/AuthShell';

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

export function Register() {
  const registerAsCustomer = useAuthStore((s) => s.registerAsCustomer);
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  const [form, setForm] = useState({ fullName: '', phone: '', email: '', city: '' as CityCode | '', username: '', password: '', confirm: '' });
  const [agree, setAgree] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const level = useMemo(() => passwordLevel(form.password), [form.password]);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  function validate(): Record<string, string> {
    const errs: Record<string, string> = {};
    if (validateName(form.fullName)) errs.fullName = 'Họ tên từ 2 đến 80 ký tự.';
    if (!isValidPhone(form.phone)) errs.phone = 'Số điện thoại di động Việt Nam (VD: 09xxxxxxxx).';
    if (!isValidEmail(form.email)) errs.email = 'Email chưa đúng định dạng.';
    if (validateUsername(form.username) || /\s/.test(form.username.trim())) errs.username = 'Tên đăng nhập 3–100 ký tự, không chứa khoảng trắng.';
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
      const username = sanitizeText(form.username, 100);
      await registerAsCustomer({
        username,
        password: form.password,
        password_confirm: form.confirm,
        full_name: sanitizeText(form.fullName, 80),
        phone: normalizePhone(form.phone),
        email: form.email.trim().toLowerCase(),
        city: form.city || null,
      });
      navigate('/login', { replace: true, state: { registered: true, identifier: username, from } });
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      image="/vehicles/crawl/vf8/vf8_bottom_banner.webp"
      imageAlt="VinFast VF 8 trên cung đường ven biển"
      eyebrow="Tạo tài khoản"
      title={<>Hành trình xanh<br />bắt đầu từ đây.</>}
      lede="Một tài khoản cho cả hành trình chọn xe: tư vấn AI cá nhân hóa, so sánh, dự toán lăn bánh và đặt lịch lái thử tại showroom gần bạn."
      highlights={[
        { title: 'Miễn phí', text: 'Không phát sinh chi phí khi đăng ký.' },
        { title: 'Bảo mật', text: 'Thông tin chỉ dùng để tư vấn viên liên hệ bạn.' },
        { title: 'Đúng showroom', text: 'Yêu cầu được chuyển đến tư vấn viên tại khu vực bạn chọn.' },
      ]}
      formTitle="Đăng ký tài khoản"
      formLede="Điền thông tin liên hệ để tư vấn viên hỗ trợ bạn nhanh hơn."
      footer={<>Đã có tài khoản? <Link to="/login" state={from ? { from } : undefined}>Đăng nhập</Link></>}
    >
      <form className="auth__form" onSubmit={onSubmit} noValidate>
        <AuthField id="reg-name" label="Họ và tên" value={form.fullName} onChange={set('fullName')} autoComplete="name" maxLength={80} error={fieldErrors.fullName} autoFocus />
        <div className="auth__row">
          <AuthField id="reg-phone" label="Số điện thoại" value={form.phone} onChange={set('phone')} autoComplete="tel" inputMode="tel" placeholder="09xxxxxxxx" maxLength={14} error={fieldErrors.phone} />
          <AuthField id="reg-email" label="Email" type="email" value={form.email} onChange={set('email')} autoComplete="email" inputMode="email" maxLength={160} error={fieldErrors.email} />
        </div>
        <div className="auth-field">
          <label htmlFor="reg-city">Khu vực của bạn</label>
          <select id="reg-city" className="auth-select" value={form.city} onChange={set('city')}>
            <option value="">Chưa chọn</option>
            <option value="hcm">TP. Hồ Chí Minh</option>
            <option value="hn">Hà Nội</option>
          </select>
          <small>Dùng để chuyển yêu cầu tới showroom gần bạn nhất.</small>
        </div>
        <AuthField id="reg-username" label="Tên đăng nhập" value={form.username} onChange={set('username')} autoComplete="username" maxLength={100} error={fieldErrors.username} hint="Bạn cũng có thể đăng nhập bằng email hoặc số điện thoại." />
        <AuthField
          id="reg-password"
          label="Mật khẩu"
          type={showPassword ? 'text' : 'password'}
          value={form.password}
          onChange={set('password')}
          autoComplete="new-password"
          maxLength={72}
          error={fieldErrors.password}
          trailing={<PasswordToggle visible={showPassword} onToggle={() => setShowPassword((v) => !v)} />}
        />
        {form.password && (
          <div aria-live="polite">
            <div className="auth-strength" data-level={level} aria-hidden="true"><span /><span /><span /><span /></div>
            <small style={{ fontSize: 12.5, color: 'var(--auth-muted)' }}>Độ mạnh mật khẩu: {LEVEL_LABEL[level]}</small>
          </div>
        )}
        <AuthField
          id="reg-confirm"
          label="Nhập lại mật khẩu"
          type={showPassword ? 'text' : 'password'}
          value={form.confirm}
          onChange={set('confirm')}
          autoComplete="new-password"
          maxLength={72}
          error={fieldErrors.confirm}
        />
        <label className="auth__check">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} aria-invalid={fieldErrors.agree ? true : undefined} />
          <span>Tôi đồng ý để VinFast lưu và sử dụng thông tin liên hệ cho mục đích tư vấn, lái thử.</span>
        </label>
        {fieldErrors.agree && <em className="auth__notice auth__notice--error" role="alert" style={{ fontStyle: 'normal' }}>{fieldErrors.agree}</em>}
        {error && <p className="auth__notice auth__notice--error" role="alert">{error}</p>}
        <button type="submit" className="auth__submit" disabled={busy}>
          {busy ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}
          {!busy && <span className="auth__submit-arrow" aria-hidden="true">→</span>}
        </button>
      </form>
    </AuthShell>
  );
}
