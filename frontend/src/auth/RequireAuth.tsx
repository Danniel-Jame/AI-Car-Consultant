/** Route guards — frontend mirrors backend RBAC, never bypasses it. */
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../store/authStore';
import { Spinner } from '../components/ui/Spinner';
import type { Role } from '../types/api';

function Loading() {
  const { t } = useTranslation();
  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '64px 0' }}>
      <Spinner label={t('auth.checking')} />
    </div>
  );
}

export function RequireCustomer() {
  const { status, user } = useAuthStore();
  const location = useLocation();
  if (status === 'loading') return <Loading />;
  // Expired sessions recover via login with the original destination kept.
  if (status === 'expired' || status === 'anonymous' || !user) {
    return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  }
  if (user.role !== 'customer') return <Navigate to="/staff" replace />;
  return <Outlet />;
}

/** Shown in place of a staff page the signed-in account may not use. */
export function NoPermission() {
  const { t } = useTranslation();
  return (
    <div className="consult__page">
      <section className="staff-denied" role="alert">
        <span className="staff-denied__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
        </span>
        <h1>{t('staff.noAccessTitle')}</h1>
        <p>{t('staff.noAccessBody')}</p>
        <Link to="/staff">{t('staff.backToPortal')}</Link>
      </section>
    </div>
  );
}

/**
 * Staff portal pages. Every staff account sees the same portal; `roles`
 * limits a page to some roles and everyone else gets <NoPermission/>.
 */
export function RequireStaff({ roles }: { roles?: Role[] }) {
  const { status, user } = useAuthStore();
  const location = useLocation();
  if (status === 'loading') return <Loading />;
  if (status === 'expired' || status === 'anonymous' || !user) {
    return <Navigate to="/staff/login" state={{ from: location.pathname + location.search }} replace />;
  }
  if (user.role !== 'consultant' && user.role !== 'admin') return <Navigate to="/" replace />;
  if (roles && !roles.includes(user.role)) return <NoPermission />;
  return <Outlet />;
}

/** Old /consultant/* and /admin/* bookmarks land on the merged staff portal. */
export function LegacyStaffRedirect({ to }: { to: string }) {
  const location = useLocation();
  const rest = location.pathname.replace(/^\/(consultant|admin)(\/login)?/, '');
  const target = location.pathname.endsWith('/login') ? '/staff/login' : `${to}${rest}`;
  return <Navigate to={target || '/staff'} replace />;
}
