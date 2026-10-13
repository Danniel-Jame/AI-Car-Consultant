/** Role switch for the shared staff routes: same URL, role-scoped content. */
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
  return isAdmin ? <AdminOverview analytics /> : <ConsultantAnalytics />;
}
