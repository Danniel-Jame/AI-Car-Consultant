/**
 * Customer sign-in form (framed by CustomerAuth). Only customer accounts are accepted here (backend
 * portal=customer); staff use the staff portal. After sign-in the user goes
 * back to the protected page that sent them here, otherwise to the home page;
 * a new account with an empty needs profile is first sent through /onboarding.
 */
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { ApiError, apiErrorMessage } from '../lib/api';
import { sanitizeText, validatePassword } from '../lib/validators';
import { shouldOnboard } from '../lib/onboarding';
import { AuthField, PasswordToggle } from './auth/AuthShell';

export interface LoginState {
  from?: string;
  registered?: boolean;
  identifier?: string;
}

/** Only return to in-app customer pages; never bounce into staff or auth routes. */
function safeReturnPath(from?: string): string {
  if (!from || !from.startsWith('/') || from.startsWith('//')) return '/';
  if (/^\/(login|register|staff|consultant|admin)(\/|$|\?)/.test(from)) return '/';
  return from;
}

/** `active`: the form is the visible pane of the shared auth card (only then may it take focus). */
export function LoginForm({ active = true }: { active?: boolean }) {
  const loginCustomer = useAuthStore((s) => s.loginCustomer);
  const status = useAuthStore((s) => s.status);
  const authError = useAuthStore((s) => s.error);
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LoginState | null) ?? {};

  const [identifier, setIdentifier] = useState(state.identifier ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [staffAccount, setStaffAccount] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const busy = status === 'loading';

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const errs: Record<string, string> = {};
    if (identifier.trim().length < 3) errs.identifier = 'Nhập email hoặc số điện thoại.';
    if (validatePassword(password)) errs.password = 'Mật khẩu từ 6 đến 128 ký tự.';
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;
    try {
      await loginCustomer(sanitizeText(identifier, 160), password, remember);
      const target = safeReturnPath(state.from);
      // New accounts set up their needs profile first, then continue where they were going.
      const me = useAuthStore.getState().user;
      if (me && await shouldOnboard(me, Boolean(state.registered))) {
        navigate('/onboarding', { replace: true, state: { from: target } });
      } else {
        navigate(target, { replace: true });
      }
    } catch (err) {
      // 401 = wrong identifier/password; 403 = a staff account on the customer portal.
      setStaffAccount(err instanceof ApiError && err.status === 403);
      setError(err instanceof ApiError && err.status === 401
        ? 'Thông tin đăng nhập chưa đúng. Vui lòng kiểm tra lại.'
        : err instanceof ApiError && err.status === 403 ? err.detail : apiErrorMessage(err));
    }
  }

  return (
      <form className="auth__form" onSubmit={onSubmit} noValidate>
        {state.registered && !error && (
          <p className="auth__notice auth__notice--ok" role="status">
            Đăng ký thành công. Vui lòng đăng nhập để bắt đầu.
          </p>
        )}
        {status === 'expired' && authError && <p className="auth__notice auth__notice--warn" role="alert">{authError}</p>}
        <AuthField
          id="login-identifier"
          label="Email hoặc số điện thoại"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          autoComplete="username"
          maxLength={160}
          autoFocus={active && !state.identifier}
          error={fieldErrors.identifier}
        />
        <AuthField
          id="login-password"
          label="Mật khẩu"
          type={showPassword ? 'text' : 'password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          maxLength={128}
          autoFocus={active && Boolean(state.identifier)}
          error={fieldErrors.password}
          trailing={<PasswordToggle visible={showPassword} onToggle={() => setShowPassword((v) => !v)} />}
        />
        <div className="auth__options">
          <label className="auth__check">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            <span>Ghi nhớ đăng nhập trên thiết bị này</span>
          </label>
        </div>
        {error && (
          <p className="auth__notice auth__notice--error" role="alert">
            {error}
            {staffAccount && <> <Link to="/staff/login" className="auth__link">Mở Cổng nhân viên</Link></>}
          </p>
        )}
        <button type="submit" className="auth__submit" disabled={busy}>
          {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
          {!busy && <span className="auth__submit-arrow" aria-hidden="true">→</span>}
        </button>
      </form>
  );
}
