/**
 * Lead page for both staff roles, as a paged list or a Kanban board.
 * Consultant: own leads from the layout poller. Admin: every lead, with
 * showroom / consultant filters, manual assignment and re-opening to the pool.
 * A showroom has a small team, so the consultant filter and the per-lead
 * "Phụ trách" picker only offer the consultants of that showroom (or city).
 * Filters live in the URL so other pages can link to a filtered view
 * (e.g. `?consultant=<id>` from the team page).
 */
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAsync, useAsyncRetry } from 'react-use';
import { assignAdminLead, fetchAdminConsultants, fetchAdminLeads, rerouteAdminLead } from '../../api/adminApi';
import { listShowrooms } from '../../api/showroomApi';
import { apiErrorMessage } from '../../lib/api';
import { classificationT, leadStatusT } from '../../lib/consultantLabels';
import { CLASSIFICATIONS, LEAD_STAGES, leadStage, useVehicleNames, vehicleLabel } from '../../lib/consultantTheme';
import { LEAD_SOURCE_LABELS, leadSourceT, timeSlotLabelT } from '../../lib/slots';
import { toUILang } from '../../lib/format';
import { useAuthStore } from '../../store/authStore';
import { useConsultantLeads } from '../../layouts/StaffLayout';
import { Spinner } from '../../components/ui/Spinner';
import { Pagination, usePaged } from '../../components/staff/Pagination';
import { useStaffLive } from '../../components/staff/useStaffLive';
import { LeadKanban } from '../consultant/Pipeline';
import { AiBadge } from '../../components/staff/AiBadge';
import './staffPages.css';

interface Row {
  lead_id: string;
  name: string;
  phone: string;
  status: string;
  interested_vehicle_ids: string[];
  preferred_contact_time?: string | null;
  source?: string | null;
  showroom_id?: string | null;
  showroom_name?: string | null;
  area?: string | null;
  consultant_id?: string | null;
  consultant_name?: string | null;
  assignment_reason?: string | null;
  classification?: string | null;
  created_at: string;
  updated_at: string;
}

const PERIODS: Array<{ value: string; label: string; days?: number }> = [
  { value: '', label: 'Mọi thời gian' },
  { value: '7', label: '7 ngày qua', days: 7 },
  { value: '30', label: '30 ngày qua', days: 30 },
  { value: '90', label: '90 ngày qua', days: 90 },
];
const UNASSIGNED = 'none';

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function StaffLeads() {
  const { t, i18n } = useTranslation();
  const lang = toUILang(i18n.language);
  const locale = lang === 'en' ? 'en-US' : 'vi-VN';
  const isAdmin = useAuthStore((s) => s.user?.role === 'admin');
  const names = useVehicleNames();
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'kanban' ? 'kanban' : 'list';
  const status = params.get('status') ?? '';
  const consultant = params.get('consultant') ?? '';
  const classification = params.get('class') ?? '';
  const source = params.get('source') ?? '';
  const vehicle = params.get('vehicle') ?? '';
  const period = params.get('period') ?? '';
  const [query, setQuery] = useState(() => params.get('q') ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const consultantFeed = useConsultantLeads();
  const adminLeads = useAsyncRetry(() => (isAdmin ? fetchAdminLeads() : Promise.resolve([])), [isAdmin]);
  const consultants = useAsync(() => (isAdmin ? fetchAdminConsultants() : Promise.resolve([])), [isAdmin]);
  const showrooms = useAsync(() => listShowrooms().catch(() => []), []);
  useStaffLive(() => { if (isAdmin) adminLeads.retry(); });
  const showroomNames = useMemo(() => new Map((showrooms.value ?? []).map((s) => [s.id, s.name])), [showrooms.value]);
  const activeConsultants = useMemo(() => (consultants.value ?? []).filter((c) => c.active), [consultants.value]);
  // A link such as ?consultant=<id> (team page) implies that consultant's showroom.
  const showroom = params.get('showroom')
    ?? (consultant && consultant !== UNASSIGNED ? activeConsultants.find((c) => c.id === consultant)?.showroom_id ?? '' : '');
  const showroomTeam = useMemo(() => activeConsultants.filter((c) => c.showroom_id === showroom), [activeConsultants, showroom]);

  const rows: Row[] = useMemo(() => (isAdmin
    ? (adminLeads.value ?? [])
    : consultantFeed.leads.map((l) => ({ ...l, showroom_name: l.showroom_id ? showroomNames.get(l.showroom_id) : null }))),
  [isAdmin, adminLeads.value, consultantFeed.leads, showroomNames]);

  const vehicleOptions = useMemo(() => {
    const ids = new Set(rows.flatMap((r) => r.interested_vehicle_ids));
    return [...ids].map((id) => ({ id, name: names[id] ?? id })).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [rows, names]);

  // Every filter except status, so the status tabs show counts for the rest of the selection.
  const base = useMemo(() => {
    const days = PERIODS.find((p) => p.value === period)?.days;
    const since = days ? Date.now() - days * 86_400_000 : 0;
    const q = norm(query.trim());
    return rows
      .filter((r) => !showroom || r.showroom_id === showroom)
      .filter((r) => !consultant || (consultant === UNASSIGNED ? !r.consultant_id : r.consultant_id === consultant))
      .filter((r) => !source || (r.source ?? 'contact') === source)
      .filter((r) => !classification || (classification === UNASSIGNED ? !r.classification : r.classification === classification))
      .filter((r) => !vehicle || r.interested_vehicle_ids.includes(vehicle))
      .filter((r) => !since || +new Date(r.created_at) >= since)
      .filter((r) => !q || norm(`${r.name} ${r.phone}`).includes(q))
      .sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
  }, [rows, showroom, consultant, classification, source, vehicle, period, query]);
  const filtered = useMemo(() => base.filter((r) => !status || leadStage(r.status) === status), [base, status]);
  const counts = useMemo(() => LEAD_STAGES.reduce<Record<string, number>>((acc, s) => {
    acc[s.key] = base.filter((r) => leadStage(r.status) === s.key).length;
    return acc;
  }, {}), [base]);
  const paged = usePaged(filtered, [status, showroom, consultant, classification, source, vehicle, period, query].join('|'));
  /** Who may take this lead: its showroom's team, else its city's, else everyone active. */
  const teamFor = (r: Row) => {
    const lead = r.showroom_id ? activeConsultants.filter((c) => c.showroom_id === r.showroom_id) : [];
    if (lead.length) return lead;
    const city = (showrooms.value ?? []).find((s) => s.id === r.showroom_id)?.city;
    const cityTeam = city ? activeConsultants.filter((c) => c.city === city) : [];
    return cityTeam.length ? cityTeam : activeConsultants;
  };
  const hasFilters = Boolean(params.get('showroom') || consultant || classification || source || vehicle || period || query);

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  }

  function clearFilters() {
    const next = new URLSearchParams();
    if (view === 'kanban') next.set('view', 'kanban');
    if (status) next.set('status', status);
    setParams(next, { replace: true });
    setQuery('');
  }

  async function run(leadId: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(leadId);
    setNotice(null);
    try {
      await fn();
      adminLeads.retry();
      setNotice({ kind: 'ok', text: ok });
    } catch (err) {
      setNotice({ kind: 'error', text: apiErrorMessage(err) });
    } finally {
      setBusy(null);
    }
  }

  const loading = isAdmin ? adminLeads.loading && !adminLeads.value : false;

  return (
    <div className="consult__page">
      <header className="consult__page-head consult__page-head--row">
        <h1>{isAdmin ? 'Tất cả lead' : 'Lead của tôi'}</h1>
        <nav className="consult__view-switch" aria-label="Kiểu hiển thị">
          <Link to={{ search: (() => { const p = new URLSearchParams(params); p.delete('view'); return p.toString(); })() }}
            className={view === 'list' ? 'is-active' : undefined} aria-current={view === 'list' ? 'page' : undefined}>Danh sách</Link>
          <Link to={{ search: (() => { const p = new URLSearchParams(params); p.set('view', 'kanban'); return p.toString(); })() }}
            className={view === 'kanban' ? 'is-active' : undefined} aria-current={view === 'kanban' ? 'page' : undefined}>Kanban</Link>
        </nav>
      </header>

      {view === 'list' && (
        <div className="st-tabs" role="group" aria-label="Lọc theo trạng thái">
          <button type="button" aria-pressed={!status} onClick={() => setParam('status', '')}>Tất cả <span className="tnum">{base.length}</span></button>
          {LEAD_STAGES.map((s) => (
            <button key={s.key} type="button" aria-pressed={status === s.key} onClick={() => setParam('status', s.key)}>
              {leadStatusT(s.key, t)} <span className="tnum">{counts[s.key]}</span>
            </button>
          ))}
        </div>
      )}

      <div className="st-filters">
        <label className="st-filters__search">
          Tìm kiếm
          <input className="consult__select" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('crm.searchPh')} maxLength={80} />
        </label>
        <label>
          Nguồn
          <select className="consult__select" value={source} onChange={(e) => setParam('source', e.target.value)}>
            <option value="">Tất cả nguồn</option>
            {Object.entries(LEAD_SOURCE_LABELS).map(([key]) => <option key={key} value={key}>{leadSourceT(key, t)}</option>)}
          </select>
        </label>
        <label>
          Phân loại
          <select className="consult__select" value={classification} onChange={(e) => setParam('class', e.target.value)}>
            <option value="">Tất cả</option>
            {CLASSIFICATIONS.map((c) => <option key={c.key} value={c.key}>{classificationT(c.key, t)}</option>)}
            <option value={UNASSIGNED}>{t('leadStage.unclassified')}</option>
          </select>
        </label>
        <label>
          Dòng xe
          <select className="consult__select" value={vehicle} onChange={(e) => setParam('vehicle', e.target.value)}>
            <option value="">Tất cả dòng xe</option>
            {vehicleOptions.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </label>
        <label>
          Thời gian tạo
          <select className="consult__select" value={period} onChange={(e) => setParam('period', e.target.value)}>
            {PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </label>
        {isAdmin && (
          <>
            <label>
              Showroom
              <select className="consult__select" value={showroom} onChange={(e) => {
                const next = new URLSearchParams(params);
                if (e.target.value) next.set('showroom', e.target.value); else next.delete('showroom');
                // The consultant belongs to the previous showroom: start the team choice again.
                if (consultant !== UNASSIGNED) next.delete('consultant');
                setParams(next, { replace: true });
              }}>
                <option value="">Tất cả showroom</option>
                {(showrooms.value ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label>
              Tư vấn viên
              <select className="consult__select" value={consultant} onChange={(e) => setParam('consultant', e.target.value)}>
                <option value="">{showroom ? 'Cả đội showroom' : 'Tất cả'}</option>
                <option value={UNASSIGNED}>Chưa có người nhận</option>
                {showroom
                  ? showroomTeam.map((c) => <option key={c.id} value={c.id}>{c.full_name ?? c.username}</option>)
                  : <option disabled value="__pick">Chọn showroom để xem tư vấn viên</option>}
              </select>
            </label>
          </>
        )}
        {hasFilters && <button type="button" className="st-filters__reset" onClick={clearFilters}>Xóa bộ lọc</button>}
      </div>

      {notice && <p role={notice.kind === 'error' ? 'alert' : 'status'} className={`consult__notice consult__notice--${notice.kind}`}>{notice.text}</p>}

      {loading ? (
        <Spinner label={t('crm.loadingLeads')} />
      ) : adminLeads.error ? (
        <p role="alert" className="consult__notice consult__notice--error">{apiErrorMessage(adminLeads.error)}</p>
      ) : view === 'kanban' ? (
        <LeadKanban leads={base} isAdmin={isAdmin} names={names} refresh={isAdmin ? adminLeads.retry : consultantFeed.refresh} />
      ) : filtered.length === 0 ? (
        <p className="consult__muted">{t('crm.noLead')} {t('crm.tryOtherFilter')}</p>
      ) : (
        <>
          <div className="consult__table-wrapper">
            <table className="consult__table st-leads-table">
              <thead>
                <tr>
                  <th>{t('crm.customer')}</th>
                  <th>{t('crm.carInterest')}</th>
                  <th>Nguồn</th>
                  <th>Showroom</th>
                  {isAdmin && <th>Phụ trách</th>}
                  <th>{t('crm.status')}</th>
                  <th>{t('crm.createdAt')}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {paged.items.map((r) => (
                  <tr key={r.lead_id}>
                    <td>
                      <div className="st-person">
                        <span className="ai-name"><strong>{r.name}</strong><AiBadge source={r.source} /></span>
                        <a className="st-tel" href={`tel:${r.phone}`}>{r.phone}</a>
                      </div>
                    </td>
                    <td>{vehicleLabel(r.interested_vehicle_ids, names)}</td>
                    <td>
                      <span className="st-nowrap">{r.source ? leadSourceT(r.source, t) : t('source.contact')}</span>
                      {r.preferred_contact_time && <><br /><small>{timeSlotLabelT(r.preferred_contact_time, t, lang)}</small></>}
                    </td>
                    <td className="st-nowrap">{r.area ?? r.showroom_name ?? (r.showroom_id ? showroomNames.get(r.showroom_id) : null) ?? <small>Chưa chọn</small>}</td>
                    {isAdmin && (
                      <td>
                        <select
                          className="consult__select st-assign"
                          value={r.consultant_id ?? ''}
                          disabled={busy === r.lead_id}
                          onChange={(e) => void run(r.lead_id, () => assignAdminLead(r.lead_id, e.target.value || null), 'Đã cập nhật người phụ trách.')}
                          aria-label={`Phân công lead ${r.name}`}
                        >
                          <option value="">— Chưa có người nhận —</option>
                          {teamFor(r).map((c) => <option key={c.id} value={c.id}>{c.full_name ?? c.username}</option>)}
                          {/* Keep a current owner from another team selectable. */}
                          {r.consultant_id && !teamFor(r).some((c) => c.id === r.consultant_id) && (
                            <option value={r.consultant_id}>{r.consultant_name ?? 'Tư vấn viên khác'}</option>
                          )}
                        </select>
                      </td>
                    )}
                    <td>
                      <div className="st-status-cell">
                        <span className={`status-pill status-pill--${leadStage(r.status)}`}>{leadStatusT(r.status, t)}</span>
                        {r.classification && <span className={`class-pill class-pill--${r.classification}`}>{classificationT(r.classification, t)}</span>}
                      </div>
                    </td>
                    <td>{new Date(r.created_at).toLocaleDateString(locale)}<br /><small>{new Date(r.created_at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</small></td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <Link to={`/staff/leads/${r.lead_id}`}>{t('crm.detail')}</Link>
                      {isAdmin && !['completed', 'lost'].includes(leadStage(r.status)) && (
                        <>
                          {' · '}
                          <button type="button" className="consult__linkbtn" disabled={busy === r.lead_id}
                            onClick={() => void run(r.lead_id, () => rerouteAdminLead(r.lead_id), 'Đã mở lại lead cho đội tư vấn nhận.')}>
                            Mở lại cho đội nhận
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination {...paged} unit="lead" />
        </>
      )}
    </div>
  );
}
