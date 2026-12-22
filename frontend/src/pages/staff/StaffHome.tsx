/** Role switch for the shared staff routes: same URL, role-scoped content. */
import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { ConsultantDashboard } from '../consultant/Dashboard';
import { ConsultantAnalytics } from '../consultant/Analytics';
import { AdminOverview } from './AdminOverview';

export function StaffDashboard() {
  const isAdmin = useAuthStore((s) => s.user?.role === 'admin');
  return isAdmin ? <AdminOverview /> : <ConsultantDashboard />;
}

export function StaffAnalytics() {
  const isAdmin = useAuthStore((s) => s.user?.role === 'admin');
  // Admins read system analytics on the dashboard and the vehicle trend page.
  return isAdmin ? <Navigate to="/staff/trends" replace /> : <ConsultantAnalytics />;
}
