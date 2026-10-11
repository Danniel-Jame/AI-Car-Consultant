/** Route guards — frontend mirrors backend RBAC, never bypasses it. */
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../store/authStore';
import { Spinner } from '../components/ui/Spinner';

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
  if (user.role === 'admin') return <Navigate to="/admin" replace />;
  if (user.role !== 'customer') return <Navigate to="/consultant" replace />;
  return <Outlet />;
}

export function RequireConsultant() {
  const { status, user } = useAuthStore();
  const location = useLocation();
  if (status === 'loading') return <Loading />;
  if (status === 'expired' || status === 'anonymous' || !user) {
    return <Navigate to="/consultant/login" state={{ from: location.pathname }} replace />;
  }
  if (user.role !== 'consultant') return <Navigate to="/" replace />;
  return <Outlet />;
}

export function RequireAdmin() {
  const { status, user } = useAuthStore();
  const location = useLocation();
  if (status === 'loading') return <Loading />;
  if (status === 'expired' || status === 'anonymous' || !user) {
    return <Navigate to="/admin/login" state={{ from: location.pathname }} replace />;
  }
  if (user.role !== 'admin') return <Navigate to="/" replace />;
  return <Outlet />;
}

export function RedirectIfAuthed() {
  const { status, user } = useAuthStore();
  if (status === 'loading') return <Loading />;
  if (user?.role === 'admin') return <Navigate to="/admin" replace />;
  if (user?.role === 'consultant') return <Navigate to="/consultant" replace />;
  if (user?.role === 'customer') return <Outlet />;
  return <Outlet />;
}
