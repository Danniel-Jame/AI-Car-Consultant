/**
 * Staff portal sign-in: one form for consultants and admins. The account's
 * own role (from the backend) decides which features the portal unlocks;
 * customer accounts are refused (portal=staff). The page is staff-only: no links
 * back to the customer site.
 */
import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../store/authStore';
import { ApiError, apiErrorMessage } from '../../lib/api';
import { AuthField, AuthShell, PasswordToggle } from '../auth/AuthShell';

export function StaffLogin() {
  const { t } = useTranslation();
  const loginStaff = useAuthStore((s) => s.loginStaff);
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = status === 'loading';

  if (user && (user.role === 'consultant' || user.role === 'admin')) return <Navigate to="/staff" replace />;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (username.trim().length < 3 || password.length < 1) {
      setError('Nhập tên đăng nhập và mật khẩu.');
      return;
    }
    try {
      await loginStaff(username, password, remember);
      navigate(from && from.startsWith('/staff') ? from : '/staff', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? 'Tên đăng nhập hoặc mật khẩu chưa đúng.'
        : err instanceof ApiError && err.status === 403 ? err.detail : apiErrorMessage(err));
    }
  }

  return (
    <AuthShell
      brand
      tone="dark"
      image="/vehicles/crawl/vf_wild/exterior-desert-side.webp"
      imageAlt="VinFast VF Wild băng qua đồi cát"
      photoPosition="90% 50%"
      eyebrow="V-Showroom · Nội bộ"
      title={<>Cổng<br />nhân viên.</>}
      lede="Một không gian làm việc chung cho toàn bộ nhân viên. Quyền sử dụng chức năng được cấp theo tài khoản."
      panes={[{
        key: 'staff',
        formTitle: 'Đăng nhập nhân viên',
        formLede: 'Hệ thống tự nhận diện vai trò theo tài khoản của bạn.',
        content: (
          <form className="auth__form" onSubmit={onSubmit} noValidate>
            {status === 'expired' && <p className="auth__notice auth__notice--warn" role="alert">Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.</p>}
            <AuthField id="staff-username" label={t('auth.username')} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" maxLength={160} autoFocus />
            <AuthField
              id="staff-password"
              label={t('auth.password')}
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              maxLength={128}
              trailing={<PasswordToggle visible={showPassword} onToggle={() => setShowPassword((v) => !v)} />}
            />
            <div className="auth__options">
              <label className="auth__check">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                <span>Ghi nhớ mật khẩu</span>
              </label>
            </div>
            {error && <p className="auth__notice auth__notice--error" role="alert">{error}</p>}
            <button type="submit" className="auth__submit" disabled={busy}>
              {busy ? t('auth.loggingIn') : t('common.login')}
              {!busy && <span className="auth__submit-arrow" aria-hidden="true">→</span>}
            </button>
          </form>
        ),
      }]}
    />
  );
}
