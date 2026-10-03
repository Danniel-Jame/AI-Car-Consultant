/**
 * Consultant shell — V SHOWROOM operational CRM (same design system, denser).
 * Single polling owner: polls assigned leads every 30s, pauses on hidden
 * tab, refreshes on visibility return, stops on 401, cleans up on unmount.
 * New leads surface as a "Lead mới" badge + toast (no fake websockets).
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../store/authStore';
import { listAssignedLeads } from '../api/leadApi';
import { ApiError } from '../lib/api';
import type { LeadResponse } from '../types/api';
import { LanguageSwitcher } from '../i18n/LanguageSwitcher';
import './ConsultantLayout.css';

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

export function ConsultantLayout() {
  const { t } = useTranslation();
  const ITEMS = [
    { to: '/consultant', label: t('crm.overview'), end: true },
    { to: '/consultant/leads', label: t('crm.leadsNav', { defaultValue: 'Khách hàng / Leads' }) },
    { to: '/consultant/analytics', label: t('crm.analytics') },
  ];
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const [leads, setLeads] = useState<LeadResponse[]>([]);
  const [newLeadIds, setNewLeadIds] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const knownIds = useRef<Set<string> | null>(null);
  const timer = useRef<number | null>(null);

  const poll = useCallback(async () => {
    if (document.hidden) return;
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
      if (fresh.length > 0) {
        setNewLeadIds((prev) => [...fresh.map((l) => l.lead_id), ...prev].slice(0, 20));
        setToast(t('crm.newLeadToast', { n: fresh.length, defaultValue: 'Có {{n}} lead mới' }));
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        if (timer.current) window.clearInterval(timer.current);
        useAuthStore.getState().handleUnauthorized();
        navigate('/consultant/login', { replace: true });
      }
    }
  }, [navigate, t]);

  useEffect(() => {
    void poll();
    timer.current = window.setInterval(() => void poll(), 30000);
    const onVisible = () => {
      if (!document.hidden) void poll();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      if (timer.current) window.clearInterval(timer.current);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [poll]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(id);
  }, [toast]);

  const dismissNew = useCallback(() => setNewLeadIds([]), []);

  return (
    <LeadPollContext.Provider value={{ leads, newLeadIds, newCount: newLeadIds.length, refresh: () => void poll(), dismissNew }}>
      <div className="consult">
        <aside className="consult__sidebar">
          <div className="consult__brand">
            <span className="consult__brand-mark" aria-hidden="true">V</span>
            <div>
              <strong>V SHOWROOM</strong>
              <small>{t('crm.consultantRole', { defaultValue: 'Tư vấn viên' })} · {user?.username}</small>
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
                {item.to === '/consultant/leads' && newLeadIds.length > 0 && (
                  <span
                    className="consult__badge"
                    aria-label={t('crm.newLead', { defaultValue: 'Lead mới' })}
                    style={{ marginLeft: 8, background: 'var(--vf-red-500, #dc2626)', color: '#fff', borderRadius: 999, padding: '1px 8px', fontSize: 12 }}
                  >
                    {t('crm.newLead', { defaultValue: 'Lead mới' })} · {newLeadIds.length}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
          <div className="consult__footer">
            <div className="consult__user">
              <span className="consult__avatar" aria-hidden="true">{(user?.username ?? '?').slice(0, 1).toUpperCase()}</span>
              <div>
                <strong>{user?.username}</strong>
                <small>{t('crm.consultantRole', { defaultValue: 'Tư vấn viên' })}</small>
              </div>
            </div>
            <LanguageSwitcher compact />
            <button
              type="button"
              className="consult__logout"
              onClick={() => {
                logout();
                navigate('/');
              }}
            >
              {t('common.logout')}
            </button>
          </div>
        </aside>
        <main className="consult__main">
          {toast && (
            <div role="status" style={{ background: 'var(--vf-amber-50, #fef3c7)', border: '1px solid var(--vf-amber-500, #f59e0b)', borderRadius: 10, padding: '10px 14px', marginBottom: 12 }}>
              {toast}
            </div>
          )}
          <Outlet />
        </main>
      </div>
    </LeadPollContext.Provider>
  );
}
