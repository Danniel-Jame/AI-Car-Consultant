/**
 * V SHOWROOM header — sticky minimal navigation.
 * Transparent at top; blurred surface + hairline border after scroll.
 */
import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useScroll } from 'framer-motion';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/authStore';
import { IconButton } from '../ui/IconButton';
import './TopBar.css';

const NAV_ITEMS = [
  { to: '/catalog', label: 'Khám phá xe' },
  { to: '/compare', label: 'So sánh' },
  { to: '/tco', label: 'Chi phí sở hữu' },
  { to: '/recommendations', label: 'Gợi ý cho bạn' },
];

export const TopBar = () => {
  const toggleAiDrawer = useAppStore((s) => s.toggleAiDrawer);
  const { user, logout } = useAuthStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { scrollY } = useScroll();

  useEffect(() => {
    const unsub = scrollY.on('change', (v) => setScrolled(v > 12));
    return () => unsub();
  }, [scrollY]);

  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNavOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [navOpen]);

  return (
    <header className={`v-header${scrolled ? ' is-scrolled' : ''}`}>
      <div className="v-header__inner">
        <Link to="/" className="v-header__brand" aria-label="V Showroom — trang chủ">
          <span className="v-header__mark" aria-hidden="true">V</span>
          <span className="v-header__word" translate="no">
            V SHOWROOM
            <span className="v-header__sub">AI-Powered VinFast Showroom</span>
          </span>
        </Link>

        <nav className="v-header__nav" aria-label="Điều hướng chính">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => `v-header__link${isActive ? ' is-active' : ''}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="v-header__actions">
          <button type="button" className="v-btn v-btn--sm" onClick={() => toggleAiDrawer(true)}>
            Tư vấn AI
            <span className="v-btn__arrow" aria-hidden="true">→</span>
          </button>
          {user?.role === 'consultant' ? (
            <Link to="/consultant" className="v-header__crm">
              Consultant CRM
            </Link>
          ) : (
            <Link to="/consultant/login" className="v-header__crm">
              Dành cho tư vấn viên
            </Link>
          )}
          {user ? (
            <div className="v-header__account">
              <IconButton
                variant="solid"
                size="md"
                label={menuOpen ? 'Đóng menu tài khoản' : 'Mở menu tài khoản'}
                onClick={() => setMenuOpen((v) => !v)}
              >
                <span style={{ fontWeight: 700, fontSize: 13 }}>
                  {user.username.slice(0, 1).toUpperCase()}
                </span>
              </IconButton>
              {menuOpen && (
                <div className="v-header__menu" role="menu">
                  <span className="v-header__menu-user">{user.username}</span>
                  {user.role === 'customer' && (
                    <>
                      <Link to="/profile" role="menuitem" onClick={() => setMenuOpen(false)}>
                        Hồ sơ nhu cầu
                      </Link>
                      <Link to="/my-leads" role="menuitem" onClick={() => setMenuOpen(false)}>
                        Yêu cầu của tôi
                      </Link>
                    </>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      logout();
                      setMenuOpen(false);
                    }}
                  >
                    Đăng xuất
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link to="/login" className="v-pillbtn">
              Đăng nhập
            </Link>
          )}
          <button
            type="button"
            className={`v-header__burger${navOpen ? ' is-open' : ''}`}
            aria-label={navOpen ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={navOpen}
            onClick={() => setNavOpen((v) => !v)}
          >
            <span aria-hidden="true" />
            <span aria-hidden="true" />
            <span aria-hidden="true" />
          </button>
        </div>
      </div>

      {navOpen && (
        <nav className="v-header__mobile" aria-label="Điều hướng di động">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setNavOpen(false)}
              className={({ isActive }) => `v-header__mobile-link${isActive ? ' is-active' : ''}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      )}
    </header>
  );
};
