/**
 * TopBar — sticky app navigation
 * - Glass blur on scroll
 * - Active link detection
 * - Animated brand mark
 */

import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { motion, useScroll, useTransform } from 'framer-motion';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/authStore';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import './TopBar.css';

const NAV_ITEMS = [
  { to: '/', label: 'Trang chủ', end: true },
  { to: '/catalog', label: 'Danh mục xe' },
  { to: '/compare', label: 'So sánh' },
  { to: '/tco', label: 'Chi phí (TCO)' },
  { to: '/recommendations', label: 'Gợi ý cho bạn' },
];

export const TopBar = () => {
  const toggleAiDrawer = useAppStore((s) => s.toggleAiDrawer);
  const { user, logout } = useAuthStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { scrollY } = useScroll();
  const shadowOpacity = useTransform(scrollY, [0, 80], [0, 0.08]);

  useEffect(() => {
    const unsub = scrollY.on('change', (v) => setScrolled(v > 12));
    return () => unsub();
  }, [scrollY]);

  return (
    <motion.header
      className={`vf-topbar ${scrolled ? 'vf-topbar--scrolled' : ''}`}
      style={{ boxShadow: useTransform(shadowOpacity, (v) => `0 1px ${v * 100}px rgba(7,29,63,${v})`) }}
    >
      <div className="vf-topbar__inner">
        <Link to="/" className="vf-topbar__brand" aria-label="VinFast AI Showroom — trang chủ">
          <span className="vf-topbar__wordmark" translate="no">
            VinFast
            <span className="vf-topbar__wordmark-sub">AI Showroom</span>
          </span>
        </Link>

        <nav className="vf-topbar__nav" aria-label="Điều hướng chính">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `vf-topbar__nav-link ${isActive ? 'is-active' : ''}`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="vf-topbar__mobile-nav">
          <IconButton
            variant="ghost"
            size="md"
            label={navOpen ? 'Đóng menu' : 'Mở menu'}
            onClick={() => setNavOpen((v) => !v)}
            aria-expanded={navOpen}
          >
            <span aria-hidden="true" style={{ fontSize: 18 }}>☰</span>
          </IconButton>
          {navOpen && (
            <nav className="vf-topbar__mobile-menu" aria-label="Điều hướng di động">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setNavOpen(false)}
                  className={({ isActive }) =>
                    `vf-topbar__mobile-link ${isActive ? 'is-active' : ''}`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          )}
        </div>

        <div className="vf-topbar__actions">
          <Button
            variant="ai"
            size="sm"
            onClick={() => toggleAiDrawer(true)}
            leadingIcon={<span style={{ fontSize: 14 }}>✦</span>}
          >
            AI Assistant
          </Button>
          {user?.role === 'consultant' ? (
            <Link to="/consultant" className="vf-topbar__advisor">
              Consultant CRM
            </Link>
          ) : (
            <Link to="/consultant/login" className="vf-topbar__advisor">
              Dành cho tư vấn viên
            </Link>
          )}
          {user ? (
            <div className="vf-topbar__account">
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
                <div className="vf-topbar__menu" role="menu">
                  <span className="vf-topbar__menu-user">{user.username}</span>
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
            <Link to="/login">
              <Button variant="secondary" size="sm">
                Đăng nhập
              </Button>
            </Link>
          )}
        </div>
      </div>
    </motion.header>
  );
};
