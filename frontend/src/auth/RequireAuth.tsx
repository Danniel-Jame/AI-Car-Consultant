/** Route guards — frontend mirrors backend RBAC, never bypasses it. */
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { Spinner } from '../components/ui/Spinner';

function Loading() {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '64px 0' }}>
      <Spinner label="Đang kiểm tra phiên đăng nhập…" />
    </div>
  );
}

export function RequireCustomer() {
  const { status, user } = useAuthStore();
  const location = useLocation();
  if (status === 'loading' || status === 'idle') {
    if (status === 'idle') return <Navigate to="/login" state={{ from: location.pathname }} replace />;
    return <Loading />;
  }
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (user.role !== 'customer') return <Navigate to="/consultant" replace />;
  return <Outlet />;
}

export function RequireConsultant() {
  const { status, user } = useAuthStore();
  const location = useLocation();
  if (status === 'loading') return <Loading />;
  if (!user) return <Navigate to="/consultant/login" state={{ from: location.pathname }} replace />;
  if (user.role !== 'consultant') return <Navigate to="/" replace />;
  return <Outlet />;
}

export function RedirectIfAuthed() {
  const { status, user } = useAuthStore();
  if (status === 'loading') return <Loading />;
  if (user?.role === 'consultant') return <Navigate to="/consultant" replace />;
  if (user?.role === 'customer') return <Outlet />;
  return <Outlet />;
}
