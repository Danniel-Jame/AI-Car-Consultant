/** Operational CRM chrome — dense, sidebar-driven, no showroom styling. */
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import './ConsultantLayout.css';

const ITEMS = [
  { to: '/consultant', label: 'Tổng quan', end: true },
  { to: '/consultant/leads', label: 'Leads được giao' },
  { to: '/consultant/analytics', label: 'Phân tích chuyển đổi' },
];

export function ConsultantLayout() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();

  return (
    <div className="consult">
      <aside className="consult__sidebar">
        <div className="consult__brand">
          <span className="consult__brand-mark">VF</span>
          <div>
            <strong>Consultant CRM</strong>
            <small>{user?.username}</small>
          </div>
        </div>
        <nav className="consult__nav" aria-label="Consultant">
          {ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `consult__link${isActive ? ' is-active' : ''}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <button
          type="button"
          className="consult__logout"
          onClick={() => {
            logout();
            navigate('/');
          }}
        >
          Đăng xuất
        </button>
      </aside>
      <main className="consult__main">
        <Outlet />
      </main>
    </div>
  );
}
