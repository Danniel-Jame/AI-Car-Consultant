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
import { BrandLogo } from './BrandLogo';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import './TopBar.css';

const NAV_ITEMS = [
  { to: '/', label: 'Trang chủ', end: true },
  { to: '/catalog', label: 'Danh mục xe' },
  { to: '/compare', label: 'So sánh' },
  { to: '/profile', label: 'Tư vấn của tôi' },
];

export const TopBar = () => {
  const toggleAiDrawer = useAppStore((s) => s.toggleAiDrawer);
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
        <Link to="/" className="vf-topbar__brand">
          <BrandLogo size={36} animated />
          <div className="vf-topbar__brand-text">
            <span className="vf-topbar__brand-name">VinFast</span>
            <span className="vf-topbar__brand-sub">Electric</span>
          </div>
        </Link>

        <nav className="vf-topbar__nav">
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

        <div className="vf-topbar__actions">
          <Button
            variant="ai"
            size="sm"
            onClick={() => toggleAiDrawer(true)}
            leadingIcon={<span style={{ fontSize: 14 }}>✦</span>}
          >
            AI Assistant
          </Button>
          <Link to="/consultant" className="vf-topbar__advisor">
            Advisor App
          </Link>
          <IconButton variant="solid" size="md" label="Tài khoản">
            <span style={{ fontWeight: 700, fontSize: 13 }}>N</span>
          </IconButton>
        </div>
      </div>
    </motion.header>
  );
};
