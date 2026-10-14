/**
 * Staff portal shell: one frame for every staff account; the menu follows
 * the role (2026-10-14: consultants no longer see the admin tools). Data
 * scope follows the role and the backend enforces the same split.
 *
 * Live notifications (SSE) drive the bell, toasts and lead refreshes.
 * Consultants also keep a slow poll of their own leads as a fallback
 * (60 s, paused while the tab is hidden, stopped on 401).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAsync } from 'react-use';
import { useAuthStore } from '../store/authStore';
import { listAssignedLeads } from '../api/leadApi';
import { listShowrooms } from '../api/showroomApi';
import { ApiError } from '../lib/api';
import { toUILang } from '../lib/format';
import type { LeadResponse, Role, StaffNotification } from '../types/api';
import { BrandLogo } from '../components/layout/BrandLogo';
import { NotificationBell } from '../components/staff/NotificationBell';
import { notificationTitle, useStaffNotifications } from '../components/staff/useStaffNotifications';
import { LanguageSwitcher } from '../i18n/LanguageSwitcher';
import './AdminLayout.css';
import './ConsultantLayout.css';
import './StaffLayout.css';
import { announceStaffChange } from '../components/staff/useStaffLive';

interface LeadPollState {
  leads: LeadResponse[];
  newLeadIds: string[];
  newCount: number;
  refresh: () => void;
  dismissNew: () => void;
}

const LeadPollContext = createContext<LeadPollState>({
  leads: [],
  newLeadIds: [],
  newCount: 0,
  refresh: () => undefined,
  dismissNew: () => undefined,
});

export function useConsultantLeads(): LeadPollState {
  return useContext(LeadPollContext);
}

type NavItem = { to: string; label: string; icon: string; end?: boolean; badge?: boolean; roles?: Role[]; children?: Array<{ to: string; label: string }> };
type NavGroup = { title: string; items: NavItem[] };

const ICONS: Record<string, string> = {
  home: 'M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  leads: 'M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21c0-3.3 3.6-6 8-6s8 2.7 8 6',
  pipeline: 'M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v5h-4z',
  calendar: 'M4 7h16v13H4zM4 11h16M8 3v4M16 3v4',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  showroom: 'M3 21V9l9-6 9 6v12M9 21v-6h6v6',
  customers: 'M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M10 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M21 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  car: 'M5 17h14M5 17l1.5-5h11L19 17M5 17v2M19 17v2M7.5 12 9 8h6l1.5 4',
  media: 'M4 5h16v14H4zM4 15l4-4 5 5 3-3 4 4',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
};

function Icon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name] ?? ICONS.home} />
    </svg>
  );
}

const TITLES: Array<[RegExp, string]> = [
  [/^\/staff\/leads\/[^/]+/, 'staff.leadDetail'],
  [/^\/staff\/leads/, 'staff.leadsCustomers'],
  [/^\/staff\/trends/, 'staff.trends'],
  [/^\/staff\/test-drives/, 'staff.testDrives'],
  [/^\/staff\/analytics/, 'staff.analytics'],
  [/^\/staff\/team/, 'staff.team'],
  [/^\/staff\/customers/, 'staff.customers'],
  [/^\/staff\/catalog/, 'staff.catalog'],
  [/^\/staff\/media/, 'staff.media'],
  [/^\/staff/, 'staff.overview'],
];

export function StaffLayout() {
  const { t, i18n } = useTranslation();
  const locale = toUILang(i18n.language) === 'en' ? 'en-US' : 'vi-VN';
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isAdmin = user?.role === 'admin';
  const showrooms = useAsync(() => listShowrooms().catch(() => []), []);
  const myShowroom = showrooms.value?.find((s) => s.id === user?.showroom_id);

  const [leads, setLeads] = useState<LeadResponse[]>([]);
  const [newLeadIds, setNewLeadIds] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const knownIds = useRef<Set<string> | null>(null);
  const timer = useRef<number | null>(null);

  // `roles` limits an item to those roles. Mirrors the route guards in App.tsx.
  // Group titles 'Bán hàng' / 'Quản trị' and the short 'Lead' label stay
  // Vietnamese: no fitting dict key (see unmapped report).
  const groups: NavGroup[] = useMemo(() => {
    const all: NavGroup[] = [
      { title: t('staff.overview'), items: [
        { to: '/staff', label: t('staff.dashboard'), icon: 'home', end: true },
        { to: '/staff/trends', label: t('staff.trends'), icon: 'chart', roles: ['admin'] },
      ] },
      { title: 'Bán hàng', items: [
        { to: '/staff/leads', label: 'Lead', icon: 'leads', badge: true },
        { to: '/staff/test-drives', label: t('staff.testDrives'), icon: 'calendar' },
        { to: '/staff/analytics', label: t('staff.myAnalytics'), icon: 'chart', roles: ['consultant'] },
      ] },
      { title: 'Quản trị', items: [
        { to: '/staff/team', label: t('staff.team'), icon: 'showroom', roles: ['admin'], end: true,
          // One page per showroom, listed under the menu item.
          children: (showrooms.value ?? []).map((s) => ({ to: `/staff/team/${encodeURIComponent(s.id)}`, label: s.name })) },
        { to: '/staff/customers', label: t('staff.customers'), icon: 'customers', roles: ['admin'] },
        { to: '/staff/catalog', label: t('staff.catalog'), icon: 'car', roles: ['admin'] },
        { to: '/staff/media', label: t('staff.media'), icon: 'media', roles: ['admin'] },
      ] },
    ];
    return all
      .map((group) => ({ ...group, items: group.items.filter((item) => !item.roles || (user && item.roles.includes(user.role))) }))
      .filter((group) => group.items.length > 0);
  }, [user, showrooms.value, t]);

  // The first load always runs; only background refreshes pause while the tab is hidden.
  // `announce=false` refreshes without the "new lead" toast (e.g. right after a claim).
  const poll = useCallback(async (force = false, announce = true) => {
    if (isAdmin || (!force && document.hidden)) return;
    try {
      const rows = await listAssignedLeads();
      setLeads(rows);
      const ids = new Set(rows.map((l) => l.lead_id));
      if (knownIds.current === null) {
        knownIds.current = ids;
        return;
      }
      const fresh = rows.filter((l) => !knownIds.current!.has(l.lead_id));
      knownIds.current = ids;
      if (fresh.length > 0 && announce) {
        setNewLeadIds((prev) => [...fresh.map((l) => l.lead_id), ...prev].slice(0, 20));
        setToast(t('staff.newLeadsToast', { n: fresh.length }));
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        if (timer.current) window.clearInterval(timer.current);
        useAuthStore.getState().handleUnauthorized();
        navigate('/staff/login', { replace: true });
      }
    }
  }, [isAdmin, navigate, t]);

  useEffect(() => {
    if (isAdmin) return;
    void poll(true);
    timer.current = window.setInterval(() => void poll(), 60000);
    const onVisible = () => {
      if (!document.hidden) void poll();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      if (timer.current) window.clearInterval(timer.current);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [poll, isAdmin]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Close the drawer on navigation; close the account menu on outside click / Escape.
  useEffect(() => setNavOpen(false), [pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const onArrive = useCallback((item: StaffNotification) => {
    if (item.state === 'taken') return;
    setToast(`${notificationTitle(item)}: ${item.customer_name}`);
  }, []);
  // Pushed changes (a claim, an assignment) refresh "my leads" without a toast.
  const onChange = useCallback(() => {
    void poll(true, false);
    announceStaffChange();
  }, [poll]);
  const feed = useStaffNotifications(Boolean(user), { onChange, onArrive, pollMs: isAdmin ? 60_000 : undefined });

  const dismissNew = useCallback(() => setNewLeadIds([]), []);
  const titleKey = TITLES.find(([re]) => re.test(pathname))?.[1] ?? 'staff.overview';
  const title = t(titleKey);
  useEffect(() => {
    const count = feed.unread > 0 ? `(${feed.unread}) ` : '';
    document.title = `${count}${title} | ${t('staff.portalTitle')}`;
  }, [title, feed.unread, t]);
  const displayName = user?.full_name || user?.username || '';
  const shortName = isAdmin ? displayName : displayName.split(' ').slice(-1)[0];
  const greeting = shortName ? t('staff.hello', { v: shortName }) : t('staff.helloGuest');
  const roleLabel = t(isAdmin ? 'staff.adminRole' : 'staff.consultantRole');

  function onLogout() {
    logout();
    navigate('/staff/login', { replace: true });
  }

  return (
    <LeadPollContext.Provider value={{ leads, newLeadIds, newCount: newLeadIds.length, refresh: () => void poll(true), dismissNew }}>
      <div className={`staff${navOpen ? ' is-nav-open' : ''}`}>
        <aside className="staff__sidebar" aria-label={t('staff.portalAria')}>
          <div className="staff__brand">
            <BrandLogo size={30} />
          </div>
          {!isAdmin && myShowroom && (
            <div className="staff__identity">
              <strong>{myShowroom.name}</strong>
            </div>
          )}
          <nav className="staff__nav">
            {groups.map((group) => (
              <div key={group.title} className="staff__nav-group">
                <span className="staff__nav-title">{group.title}</span>
                {group.items.map((item) => {
                  return (
                    <div key={item.to} className="staff__nav-item">
                      <NavLink
                        to={item.to}
                        end={item.end}
                        className={({ isActive }) => `staff__nav-link${isActive ? ' is-active' : ''}`}
                      >
                        <Icon name={item.icon} />
                        <span>{item.label}</span>
                        {item.badge && newLeadIds.length > 0 && <span className="staff__badge" aria-label={t('staff.newLeads', { n: newLeadIds.length })}>{newLeadIds.length}</span>}
                      </NavLink>
                      {item.children && item.children.length > 0 && (
                        <div className="staff__subnav">
                          {item.children.map((child) => (
                            <NavLink key={child.to} to={child.to} className={({ isActive }) => `staff__subnav-link${isActive ? ' is-active' : ''}`}>
                              {child.label}
                            </NavLink>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </nav>
        </aside>
        {navOpen && <button type="button" className="staff__scrim" aria-label={t('staff.closeMenu')} onClick={() => setNavOpen(false)} />}

        <div className="staff__main">
          <header className="staff__topbar">
            <button type="button" className="staff__burger" aria-label={t('staff.openMenu')} aria-expanded={navOpen} onClick={() => setNavOpen((v) => !v)}>
              <span /><span /><span />
            </button>
            <div className="staff__title">
              <strong>{greeting}</strong>
              <small>{new Date().toLocaleDateString(locale, { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}</small>
            </div>
            <div className="staff__tools">
              <LanguageSwitcher compact />
              <NotificationBell feed={feed} isAdmin={isAdmin} />
              <div className="staff__account" ref={menuRef}>
                <button type="button" className="staff__avatar-btn" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
                  <span className="staff__avatar" aria-hidden="true">{displayName.slice(0, 1).toUpperCase() || '?'}</span>
                  <span className="staff__who">
                    <strong>{displayName}</strong>
                    <small>{roleLabel}</small>
                  </span>
                </button>
                {menuOpen && (
                  <div className="staff__menu" role="menu">
                    <div className="staff__menu-head">
                      <strong>{displayName}</strong>
                      <small>{user?.username}</small>
                    </div>
                    <button type="button" role="menuitem" onClick={onLogout}>{t('staff.signOut')}</button>
                  </div>
                )}
              </div>
            </div>
          </header>
          <main className="staff__content admin-main consult__main">
            {toast && <div role="status" className="consult__toast">{toast}</div>}
            <Outlet />
          </main>
        </div>
      </div>
    </LeadPollContext.Provider>
  );
}
