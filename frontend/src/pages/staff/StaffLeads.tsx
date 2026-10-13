/**
 * Lead list for both staff roles.
 * Consultant: own leads from the layout poller. Admin: every lead with
 * showroom filter, manual assignment and automatic re-routing.
 */
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAsync, useAsyncRetry } from 'react-use';
import { assignAdminLead, fetchAdminConsultants, fetchAdminLeads, rerouteAdminLead } from '../../api/adminApi';
import { listShowrooms } from '../../api/showroomApi';
import { apiErrorMessage } from '../../lib/api';
import { leadStatusVi } from '../../lib/consultantLabels';
import { LEAD_STAGES, leadStage, useVehicleNames, vehicleLabel } from '../../lib/consultantTheme';
import { ASSIGNMENT_REASON_LABELS, LEAD_SOURCE_LABELS, timeSlotLabel } from '../../lib/slots';
import { useAuthStore } from '../../store/authStore';
import { useConsultantLeads } from '../../layouts/StaffLayout';
import { Spinner } from '../../components/ui/Spinner';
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
  consultant_id?: string | null;
  consultant_name?: string | null;
  assignment_reason?: string | null;
  created_at: string;
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function StaffLeads() {
  const isAdmin = useAuthStore((s) => s.user?.role === 'admin');
  const names = useVehicleNames();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const showroom = params.get('showroom') ?? '';
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [onlyUnassigned, setOnlyUnassigned] = useState(false);

  const consultantFeed = useConsultantLeads();
  const adminLeads = useAsyncRetry(() => (isAdmin ? fetchAdminLeads() : Promise.resolve([])), [isAdmin]);
  const consultants = useAsync(() => (isAdmin ? fetchAdminConsultants() : Promise.resolve([])), [isAdmin]);
  const showrooms = useAsync(() => listShowrooms().catch(() => []), []);
  const showroomNames = useMemo(() => new Map((showrooms.value ?? []).map((s) => [s.id, s.name])), [showrooms.value]);

  const rows: Row[] = isAdmin
    ? (adminLeads.value ?? [])
    : consultantFeed.leads.map((l) => ({ ...l, showroom_name: l.showroom_id ? showroomNames.get(l.showroom_id) : null }));

  const filtered = rows
    .filter((r) => !status || leadStage(r.status) === status)
    .filter((r) => !showroom || r.showroom_id === showroom)
    .filter((r) => !onlyUnassigned || !r.consultant_id)
    .filter((r) => !query.trim() || norm(`${r.name} ${r.phone}`).includes(norm(query.trim())))
    .sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
  const counts = LEAD_STAGES.reduce<Record<string, number>>((acc, s) => {
    acc[s.key] = rows.filter((r) => leadStage(r.status) === s.key && (!showroom || r.showroom_id === showroom)).length;
    return acc;
  }, {});
  const activeConsultants = (consultants.value ?? []).filter((c) => c.active);

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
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
        <div>
          <h1>{isAdmin ? 'Tất cả lead' : 'Lead của tôi'}</h1>
          <p>{isAdmin
            ? 'Lead mới được thông báo cho cả đội tư vấn của showroom khách chọn; người bấm "Nhận lead" trước sẽ phụ trách. Bạn có thể phân công trực tiếp hoặc mở lại cho đội nhận.'
            : 'Các lead bạn đã nhận. Lead mới của showroom hiện ở chuông thông báo — bấm "Nhận lead" để nhận trước đồng nghiệp.'}</p>
        </div>
      </header>

      <div className="st-toolbar">
        <div className="st-tabs" role="group" aria-label="Lọc theo trạng thái">
          <button type="button" aria-pressed={!status} onClick={() => setParam('status', '')}>Tất cả <span className="tnum">{rows.length}</span></button>
          {LEAD_STAGES.map((s) => (
            <button key={s.key} type="button" aria-pressed={status === s.key} onClick={() => setParam('status', s.key)}>
              {s.label} <span className="tnum">{counts[s.key]}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="st-toolbar">
        <label className="consult__search">
          <span className="sr-only">Tìm theo tên hoặc số điện thoại</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm theo tên hoặc số điện thoại…" />
        </label>
        {isAdmin && (
          <>
            <select className="consult__select" value={showroom} onChange={(e) => setParam('showroom', e.target.value)} aria-label="Lọc theo showroom">
              <option value="">Tất cả showroom</option>
              {(showrooms.value ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <label className="auth__check" style={{ fontSize: 14 }}>
              <input type="checkbox" checked={onlyUnassigned} onChange={(e) => setOnlyUnassigned(e.target.checked)} />
              <span>Chỉ lead chưa phân bổ</span>
            </label>
          </>
        )}
      </div>

      {notice && <p role={notice.kind === 'error' ? 'alert' : 'status'} className={`consult__notice consult__notice--${notice.kind}`}>{notice.text}</p>}

      {loading ? (
        <Spinner label="Đang tải lead…" />
      ) : adminLeads.error ? (
        <p role="alert" className="consult__notice consult__notice--error">{apiErrorMessage(adminLeads.error)}</p>
      ) : filtered.length === 0 ? (
        <p className="consult__muted">Không có lead phù hợp bộ lọc.</p>
      ) : (
        <div className="consult__table-wrapper">
          <table className="consult__table">
            <thead>
              <tr>
                <th>Khách hàng</th>
                <th>Xe quan tâm</th>
                <th>Nguồn và khung liên hệ</th>
                <th>Showroom</th>
                {isAdmin && <th>Phụ trách</th>}
                <th>Trạng thái</th>
                <th>Tạo lúc</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.lead_id}>
                  <td>
                    <div className="st-person">
                      <strong>{r.name}</strong>
                      <a className="st-tel" href={`tel:${r.phone}`}>{r.phone}</a>
                    </div>
                  </td>
                  <td>{vehicleLabel(r.interested_vehicle_ids, names)}</td>
                  <td>
                    {LEAD_SOURCE_LABELS[r.source ?? ''] ?? 'Yêu cầu tư vấn'}
                    {r.preferred_contact_time && <><br /><small>{timeSlotLabel(r.preferred_contact_time)}</small></>}
                  </td>
                  <td>{r.showroom_name ?? (r.showroom_id ? showroomNames.get(r.showroom_id) : null) ?? <small>Chưa chọn</small>}</td>
                  {isAdmin && (
                    <td>
                      <select
                        className="consult__select st-assign"
                        value={r.consultant_id ?? ''}
                        disabled={busy === r.lead_id}
                        onChange={(e) => void run(r.lead_id, () => assignAdminLead(r.lead_id, e.target.value || null), 'Đã cập nhật người phụ trách.')}
                        aria-label={`Phân công lead ${r.name}`}
                      >
                        <option value="">— Chưa phân bổ —</option>
                        {activeConsultants.map((c) => (
                          <option key={c.id} value={c.id}>{c.full_name ?? c.username}{c.showroom_name ? ` · ${c.showroom_name}` : ''}</option>
                        ))}
                      </select>
                      {r.assignment_reason && <><br /><small>{ASSIGNMENT_REASON_LABELS[r.assignment_reason] ?? r.assignment_reason}</small></>}
                    </td>
                  )}
                  <td><span className={`status-pill status-pill--${r.status}`}>{leadStatusVi(r.status)}</span></td>
                  <td>{new Date(r.created_at).toLocaleDateString('vi-VN')}<br /><small>{new Date(r.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</small></td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <Link to={`/staff/leads/${r.lead_id}`}>Chi tiết</Link>
                    {isAdmin && (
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
      )}
    </div>
  );
}
