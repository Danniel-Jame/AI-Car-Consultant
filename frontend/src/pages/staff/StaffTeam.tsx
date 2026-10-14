/**
 * Admin: showrooms and their teams. `/staff/team` lists the showrooms as
 * table rows; `/staff/team/:showroomId` is one showroom's page (details, 30-day
 * performance, its consultants, recent leads and upcoming test drives). The
 * sidebar lists every showroom under "Showroom & đội ngũ".
 *
 * Moving a consultant to another showroom changes where new leads of that
 * showroom are routed; locking removes them from routing (existing leads stay
 * until reassigned). Pausing a showroom stops routing new leads to it.
 */
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAsyncRetry } from 'react-use';
import {
  fetchAdminConsultants, fetchAdminLeads, fetchAdminShowrooms, fetchAdminTestDrives, fetchSystemOverview,
  updateAdminConsultant, updateAdminShowroom,
} from '../../api/adminApi';
import { apiErrorMessage } from '../../lib/api';
import { classificationT, driveStatusT, leadStatusT } from '../../lib/consultantLabels';
import { leadStage, useVehicleNames, vehicleLabel } from '../../lib/consultantTheme';
import { timeSlotLabelT } from '../../lib/slots';
import { toUILang } from '../../lib/format';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { StageStrip } from '../../components/staff/StageStrip';
import { useStaffLive } from '../../components/staff/useStaffLive';
import type { AdminConsultantItem, Showroom } from '../../types/api';
import './staffPages.css';

const pct = (value: number) => `${Math.round(value * 100)}%`;

export function StaffTeam() {
  const { t } = useTranslation();
  const { showroomId } = useParams();
  const showrooms = useAsyncRetry(() => fetchAdminShowrooms(), []);
  const consultants = useAsyncRetry(() => fetchAdminConsultants(), []);
  const overview = useAsyncRetry(() => fetchSystemOverview(30), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  useStaffLive(() => overview.retry());

  async function run(key: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(key);
    setNotice(null);
    try {
      await fn();
      consultants.retry();
      showrooms.retry();
      overview.retry();
      setNotice({ kind: 'ok', text: ok });
    } catch (err) {
      setNotice({ kind: 'error', text: apiErrorMessage(err) });
    } finally {
      setBusy(null);
    }
  }

  if ((showrooms.loading && !showrooms.value) || (consultants.loading && !consultants.value)) return <Spinner label="Đang tải showroom…" />;
  const list = showrooms.value ?? [];
  const all = consultants.value ?? [];
  const stats = new Map((overview.value?.showrooms ?? []).map((s) => [s.id, s]));
  const people = new Map((overview.value?.consultants ?? []).map((c) => [c.id, c]));
  const noticeEl = notice && <p role={notice.kind === 'error' ? 'alert' : 'status'} className={`consult__notice consult__notice--${notice.kind}`}>{notice.text}</p>;

  // One table row per consultant: the same columns for every person, easy to scan and compare.
  const member = (c: AdminConsultantItem) => {
    const p = people.get(c.id);
    const name = c.full_name ?? c.username;
    return (
      <tr key={c.id} className={c.active ? undefined : 'is-locked'}>
        <td>
          <div className="sr-person">
            <span className="st-member__avatar" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
            <div>
              <strong>{name}</strong>
              <small title={c.username}>{c.username}</small>
            </div>
          </div>
        </td>
        <td>{c.phone ?? <span className="consult__muted">—</span>}</td>
        <td>{c.active ? <span className="st-chip st-chip--ok">Hoạt động</span> : <span className="st-chip">Đã khóa</span>}</td>
        <td className="tnum sr-num">{p?.total ?? c.assigned_lead_count}</td>
        <td className="tnum sr-num">{p ? p.claimed + p.consulted : c.open_lead_count ?? 0}</td>
        <td className="tnum sr-num">{p?.completed ?? c.completed_lead_count ?? 0}</td>
        <td className="tnum sr-num">{p?.hot ?? 0}</td>
        <td>
          <label>
            <span className="sr-only">Showroom của {name}</span>
            <select
              className="consult__select sr-select"
              value={c.showroom_id ?? ''}
              disabled={busy === c.id}
              onChange={(e) => void run(c.id, () => updateAdminConsultant(c.id, { showroom_id: e.target.value || null }), 'Đã chuyển showroom.')}
            >
              <option value="">Chưa gán showroom</option>
              {list.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        </td>
        <td className="sr-actions">
          <Link to={`/staff/leads?consultant=${encodeURIComponent(c.id)}`}>Xem lead</Link>
          <button type="button" className="consult__linkbtn" disabled={busy === c.id}
            onClick={() => void run(c.id, () => updateAdminConsultant(c.id, { active: !c.active }), c.active ? 'Đã tạm khóa tài khoản.' : 'Đã kích hoạt lại tài khoản.')}>
            {c.active ? 'Khóa' : 'Mở khóa'}
          </button>
        </td>
      </tr>
    );
  };

  if (showroomId) {
    const s = list.find((x) => x.id === showroomId);
    if (!s) {
      return <EmptyState title="Không tìm thấy showroom" action={<Link to="/staff/team">← Danh sách showroom</Link>} />;
    }
    return <ShowroomPage showroom={s} stats={stats.get(s.id)} team={all.filter((c) => c.showroom_id === s.id)} member={member} busy={busy} run={run} notice={noticeEl} />;
  }

  const unassigned = all.filter((c) => !c.showroom_id);
  return (
    <div className="consult__page">
      <header className="consult__page-head">
        <h1>{t('staff.team')}</h1>
      </header>
      {noticeEl}
      <div className="consult__table-wrapper">
        <table className="consult__table sr-table">
          <thead>
            <tr>
              <th>Showroom</th>
              <th>Khu vực</th>
              <th>Trạng thái</th>
              <th className="sr-num">Tư vấn viên</th>
              <th className="sr-num">Lead</th>
              <th className="sr-num">Chưa nhận</th>
              <th className="sr-num">Hoàn tất</th>
              <th><span className="sr-only">Mở</span></th>
            </tr>
          </thead>
          <tbody>
            {list.map((s) => {
              const st = stats.get(s.id);
              const team = all.filter((c) => c.showroom_id === s.id);
              return (
                <tr key={s.id} className={s.active ? undefined : 'is-locked'}>
                  <td>
                    <Link to={`/staff/team/${encodeURIComponent(s.id)}`}><strong>{s.name}</strong></Link>
                    <small className="sr-sub">{s.address}</small>
                  </td>
                  <td>{s.city_name ?? s.city}</td>
                  <td>{s.active ? <span className="st-chip st-chip--ok">Đang nhận lead</span> : <span className="st-chip">Tạm ngưng</span>}</td>
                  <td className="tnum sr-num">{team.filter((c) => c.active).length}</td>
                  <td className="tnum sr-num">{st?.total ?? 0}</td>
                  <td className="tnum sr-num">{st?.new ?? 0}</td>
                  <td className="tnum sr-num">{st ? pct(st.completion_rate) : '—'}</td>
                  <td className="sr-actions"><Link to={`/staff/team/${encodeURIComponent(s.id)}`}>Chi tiết →</Link></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {unassigned.length > 0 && (
        <section className="consult__panel">
          <h3>Tư vấn viên chưa gán showroom</h3>
          <MemberTable>{unassigned.map(member)}</MemberTable>
        </section>
      )}
    </div>
  );
}

/** Consultants as rows: who, contact, state, workload, showroom, actions. */
function MemberTable({ children }: { children: React.ReactNode }) {
  return (
    <div className="consult__table-wrapper">
      <table className="consult__table sr-table">
        <thead>
          <tr>
            <th>Tư vấn viên</th>
            <th>Điện thoại</th>
            <th>Trạng thái</th>
            <th className="sr-num">Lead</th>
            <th className="sr-num">Đang tư vấn</th>
            <th className="sr-num">Hoàn tất</th>
            <th className="sr-num" title="Khách tiềm năng cao">Tiềm năng</th>
            <th>Showroom</th>
            <th><span className="sr-only">Thao tác</span></th>
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function ShowroomPage({ showroom: s, stats, team, member, busy, run, notice }: {
  showroom: Showroom;
  stats?: import('../../types/api').SystemOverview['showrooms'][number];
  team: AdminConsultantItem[];
  member: (c: AdminConsultantItem) => React.ReactNode;
  busy: string | null;
  run: (key: string, fn: () => Promise<unknown>, ok: string) => Promise<void>;
  notice: React.ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const lang = toUILang(i18n.language);
  const locale = lang === 'en' ? 'en-US' : 'vi-VN';
  const names = useVehicleNames();
  const leads = useAsyncRetry(() => fetchAdminLeads(), []);
  const drives = useAsyncRetry(() => fetchAdminTestDrives(), []);
  const today = new Date().toISOString().slice(0, 10);
  const recent = (leads.value ?? []).filter((l) => l.showroom_id === s.id)
    .sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at)).slice(0, 6);
  const upcoming = (drives.value ?? []).filter((d) => d.showroom_id === s.id && d.requested_date >= today && d.status !== 'cancelled')
    .sort((a, b) => a.requested_date.localeCompare(b.requested_date)).slice(0, 6);

  return (
    <div className="consult__page">
      <Link to="/staff/team" className="st-back">← Tất cả showroom</Link>
      <section className="sr-hero">
        <div>
          <div className="sr-hero__chips">
            <span className="st-chip">{s.city_name ?? s.city}</span>
            <span className={`st-chip${s.active ? ' st-chip--ok' : ''}`}>{s.active ? 'Đang nhận lead' : 'Tạm ngưng nhận lead'}</span>
          </div>
          <h1>{s.name}</h1>
          <p>{s.address}</p>
          <p className="sr-hero__meta">{[s.opening_hours, s.phone ? `Hotline ${s.phone}` : null].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="sr-hero__actions">
          <Link className="lo-btn lo-btn--primary sr-hero__btn" to={`/staff/leads?showroom=${encodeURIComponent(s.id)}`}>Xem lead của showroom</Link>
          <button type="button" className="lo-btn" disabled={busy === s.id}
            onClick={() => void run(s.id, () => updateAdminShowroom(s.id, { active: !s.active }), s.active ? 'Đã tạm ngưng nhận lead cho showroom.' : 'Showroom đã nhận lead trở lại.')}>
            {s.active ? 'Tạm ngưng nhận lead' : 'Nhận lead trở lại'}
          </button>
        </div>
      </section>
      {notice}

      <section className="consult__panel">
        <div className="ov-head"><h3>Hiệu suất</h3><span className="consult__muted">Toàn bộ lead của showroom</span></div>
        {stats ? (
          <>
            <dl className="ov-showroom__stats">
              <div><dt>Lead</dt><dd className="tnum">{stats.total}</dd></div>
              <div><dt>Chưa có người nhận</dt><dd className="tnum">{stats.new}</dd></div>
              <div><dt>Đang tư vấn</dt><dd className="tnum">{stats.claimed + stats.consulted}</dd></div>
              <div><dt>Hoàn tất</dt><dd className="tnum">{stats.completed}</dd></div>
              <div><dt>Tiềm năng cao</dt><dd className="tnum">{stats.hot}</dd></div>
              <div><dt>Lái thử</dt><dd className="tnum">{stats.test_drives}</dd></div>
              <div><dt>Tỷ lệ hoàn tất</dt><dd className="tnum">{pct(stats.completion_rate)}</dd></div>
            </dl>
            <div style={{ marginTop: 16 }}><StageStrip s={stats} /></div>
          </>
        ) : <Spinner />}
      </section>

      <section className="consult__panel">
        <div className="ov-head"><h3>Đội tư vấn ({team.filter((c) => c.active).length} đang hoạt động)</h3></div>
        {team.length === 0 ? <p className="consult__muted">Showroom chưa có tư vấn viên. Gán tư vấn viên từ danh sách showroom.</p> : <MemberTable>{team.map(member)}</MemberTable>}
      </section>

      <div className="consult__dashboard-grid">
        <section className="consult__panel">
          <div className="ov-head"><h3>Lead gần đây</h3><Link className="ctasks__more" to={`/staff/leads?showroom=${encodeURIComponent(s.id)}`}>Xem tất cả →</Link></div>
          {leads.loading && !leads.value ? <Spinner /> : recent.length === 0 ? <p className="consult__muted">Chưa có lead.</p> : (
            <ul className="sr-list">
              {recent.map((l) => (
                <li key={l.lead_id}>
                  <div>
                    <Link to={`/staff/leads/${l.lead_id}`}><strong>{l.name}</strong></Link>
                    <small>{vehicleLabel(l.interested_vehicle_ids, names)} · {new Date(l.created_at).toLocaleDateString(locale)}</small>
                  </div>
                  <div className="sr-list__tags">
                    <span className={`status-pill status-pill--${leadStage(l.status)}`}>{leadStatusT(l.status, t)}</span>
                    {l.classification && <span className={`class-pill class-pill--${l.classification}`}>{classificationT(l.classification, t)}</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="consult__panel">
          <div className="ov-head"><h3>Lái thử sắp tới</h3><Link className="ctasks__more" to="/staff/test-drives">Mở lịch →</Link></div>
          {drives.loading && !drives.value ? <Spinner /> : upcoming.length === 0 ? <p className="consult__muted">Không có lịch sắp tới.</p> : (
            <ul className="sr-list">
              {upcoming.map((d) => (
                <li key={d.id}>
                  <div>
                    <Link to={`/staff/leads/${d.lead_id}`}><strong>{d.customer_name}</strong></Link>
                    <small>{d.vehicle_name} · {new Date(`${d.requested_date}T00:00:00`).toLocaleDateString(locale)}{d.preferred_time ? ` · ${timeSlotLabelT(d.preferred_time, t, lang)}` : ''}</small>
                  </div>
                  <span className={`status-pill status-pill--${d.status}`}>{driveStatusT(d.status, t)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
