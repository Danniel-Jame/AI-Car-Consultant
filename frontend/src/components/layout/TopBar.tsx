/**
 * V SHOWROOM header — sticky minimal navigation.
 * Transparent at top; blurred surface + hairline border after scroll.
 */
import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useScroll } from 'framer-motion';
import { useAuthStore } from '../../store/authStore';
import { IconButton } from '../ui/IconButton';
import { LanguageSwitcher } from '../../i18n/LanguageSwitcher';
import { BrandLogo } from './BrandLogo';
import './TopBar.css';

export const TopBar = () => {
  const { t } = useTranslation();
  const NAV_ITEMS = [
    { to: '/catalog', label: t('nav.catalog') },
    { to: '/compare', label: t('nav.compare') },
    { to: '/tco', label: t('nav.tco') },
    { to: '/recommendations', label: t('nav.recs') },
  ];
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
        <Link to="/" className="v-header__brand" aria-label={t('nav.home')}>
          <BrandLogo size={38} />
        </Link>

        <nav className="v-header__nav" aria-label={t('nav.mainNav')}>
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
          <Link to="/test-drive" className="v-btn v-header__cta">
            {t('home.bookTest')}
            <span className="v-btn__arrow" aria-hidden="true">→</span>
          </Link>
          <LanguageSwitcher compact />
          {user ? (
            <div className="v-header__account">
              <IconButton
                variant="solid"
                size="md"
                label={menuOpen ? t('nav.closeAccount') : t('nav.openAccount')}
                onClick={() => setMenuOpen((v) => !v)}
              >
                <span style={{ fontWeight: 700, fontSize: 13 }}>
                  {user.username.slice(0, 1).toUpperCase()}
                </span>
              </IconButton>
              {menuOpen && (
                <div className="v-header__menu" role="menu">
                  <span className="v-header__menu-user">{user.username}</span>
                  {user.role === 'admin' && (
                    <Link to="/admin" role="menuitem" onClick={() => setMenuOpen(false)}>
                      Trang Quản trị Admin
                    </Link>
                  )}
                  {user.role === 'consultant' && (
                    <Link to="/consultant" role="menuitem" onClick={() => setMenuOpen(false)}>
                      Cổng Tư vấn viên
                    </Link>
                  )}
                  {user.role === 'customer' && (
                    <>
                      <Link to="/profile" role="menuitem" onClick={() => setMenuOpen(false)}>
                        {t('nav.profile')}
                      </Link>
                      <Link to="/my-leads" role="menuitem" onClick={() => setMenuOpen(false)}>
                        {t('nav.myLeads')}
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
                    {t('common.logout')}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link to="/login" className="v-pillbtn">
              {t('common.login')}
            </Link>
          )}
          <button
            type="button"
            className={`v-header__burger${navOpen ? ' is-open' : ''}`}
            aria-label={navOpen ? t('nav.closeMenu') : t('nav.openMenu')}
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
        <nav className="v-header__mobile" aria-label={t('nav.mobileNav')}>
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
          <Link to="/test-drive" className="v-btn" onClick={() => setNavOpen(false)}>{t('home.bookTest')}<span className="v-btn__arrow" aria-hidden="true">→</span></Link>
        </nav>
      )}
    </header>
  );
};
