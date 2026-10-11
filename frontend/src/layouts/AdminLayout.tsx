import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { LanguageSwitcher } from '../i18n/LanguageSwitcher';
import './AdminLayout.css';

export function AdminLayout() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();

  const NAV_ITEMS = [
    { to: '/admin', label: 'Tổng quan hệ thống', icon: '📊', end: true },
    { to: '/admin/catalog', label: 'Quản lý Dòng xe & Specs', icon: '🚗' },
    { to: '/admin/media', label: 'Quản lý Màu sắc & Media', icon: '🎨' },
    { to: '/admin/leads', label: 'Quản lý Leads & Tư vấn viên', icon: '👥' },
  ];

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <span className="admin-brand-mark" aria-hidden="true">V</span>
          <div>
            <strong>VINFAST ADMIN</strong>
            <small>Hệ thống Quản trị Catalog</small>
          </div>
        </div>

        <nav className="admin-nav" aria-label="Admin Navigation">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `admin-nav-link${isActive ? ' is-active' : ''}`}
            >
              <span className="admin-nav-icon">{item.icon}</span>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="admin-footer">
          <div className="admin-user">
            <span className="admin-avatar" aria-hidden="true">
              {(user?.username ?? 'A').slice(0, 1).toUpperCase()}
            </span>
            <div className="admin-user-info">
              <strong>{user?.username}</strong>
              <small>Quản trị viên toàn quyền</small>
            </div>
          </div>
          <LanguageSwitcher compact />
          <button
            type="button"
            className="admin-logout-btn"
            onClick={() => {
              logout();
              navigate('/admin/login');
            }}
          >
            Đăng xuất
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <Outlet />
      </main>
    </div>
  );
}
