/**
 * Admin: showrooms and their consultants. Moving a consultant to another
 * showroom changes where new leads of that showroom are routed; deactivating
 * removes them from routing (existing leads stay until reassigned).
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAsyncRetry } from 'react-use';
import { fetchAdminConsultants, fetchAdminShowrooms, fetchSystemOverview, updateAdminConsultant, updateAdminShowroom } from '../../api/adminApi';
import { apiErrorMessage } from '../../lib/api';
import { Spinner } from '../../components/ui/Spinner';
import type { AdminConsultantItem } from '../../types/api';
import './staffPages.css';

export function StaffTeam() {
  const showrooms = useAsyncRetry(() => fetchAdminShowrooms(), []);
  const consultants = useAsyncRetry(() => fetchAdminConsultants(), []);
  const overview = useAsyncRetry(() => fetchSystemOverview(30), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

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

  if ((showrooms.loading && !showrooms.value) || (consultants.loading && !consultants.value)) return <Spinner label="Đang tải đội ngũ…" />;
  const all = consultants.value ?? [];
  const unassigned = all.filter((c) => !c.showroom_id);
  const stats = new Map((overview.value?.showrooms ?? []).map((s) => [s.id, s]));

  const member = (c: AdminConsultantItem) => (
    <div key={c.id} className="st-member" style={{ opacity: c.active ? 1 : 0.55 }}>
      <span className="st-member__avatar" aria-hidden="true">{(c.full_name ?? c.username).slice(0, 1).toUpperCase()}</span>
      <div className="st-member__info">
        <strong>{c.full_name ?? c.username}{!c.active && ' (đã khóa)'}</strong>
        <small>{c.username}{c.phone ? `, ${c.phone}` : ''}</small>
        <small>{c.open_lead_count ?? 0} lead đang mở, {c.converted_lead_count ?? 0} đã chốt</small>
      </div>
      <div className="st-member__controls">
        <select
          className="consult__select"
          value={c.showroom_id ?? ''}
          disabled={busy === c.id}
          aria-label={`Chuyển showroom cho ${c.full_name ?? c.username}`}
          onChange={(e) => void run(c.id, () => updateAdminConsultant(c.id, { showroom_id: e.target.value || null }), 'Đã chuyển showroom.')}
        >
          <option value="">Chưa gán</option>
          {(showrooms.value ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <button type="button" className="consult__linkbtn" disabled={busy === c.id}
          onClick={() => void run(c.id, () => updateAdminConsultant(c.id, { active: !c.active }), c.active ? 'Đã tạm khóa tài khoản.' : 'Đã kích hoạt lại tài khoản.')}>
          {c.active ? 'Khóa' : 'Mở'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="consult__page">
      <header className="consult__page-head">
        <h1>Showroom & đội ngũ</h1>
        <p>Mỗi showroom có đội tư vấn riêng. Lead đặt lịch tại showroom nào sẽ về tư vấn viên của showroom đó (người ít lead đang mở nhất được ưu tiên).</p>
      </header>
      {notice && <p role={notice.kind === 'error' ? 'alert' : 'status'} className={`consult__notice consult__notice--${notice.kind}`}>{notice.text}</p>}

      <div className="st-team">
        {(showrooms.value ?? []).map((s) => {
          const team = all.filter((c) => c.showroom_id === s.id);
          const st = stats.get(s.id);
          return (
            <article key={s.id} className="st-showroom">
              <header>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
                  <span className="st-chip">{s.city_name ?? s.city}</span>
                  <button type="button" className="consult__linkbtn" disabled={busy === s.id}
                    onClick={() => void run(s.id, () => updateAdminShowroom(s.id, { active: !s.active }), s.active ? 'Đã tạm ngưng nhận lead cho showroom.' : 'Showroom đã nhận lead trở lại.')}>
                    {s.active ? 'Tạm ngưng' : 'Kích hoạt'}
                  </button>
                </div>
                <h3>{s.name}{!s.active && ' (tạm ngưng)'}</h3>
                <p className="st-showroom__address">{s.address}</p>
                <p className="st-showroom__address">{[s.opening_hours, s.phone ? `Hotline ${s.phone}` : null].filter(Boolean).join('. ')}</p>
              </header>
              {st && (
                <dl>
                  <div><dt>Lead</dt><dd className="tnum">{st.total}</dd></div>
                  <div><dt>Đang mở</dt><dd className="tnum">{st.open}</dd></div>
                  <div><dt>Lái thử</dt><dd className="tnum">{st.test_drives}</dd></div>
                  <div><dt>Chốt</dt><dd className="tnum">{st.converted}</dd></div>
                </dl>
              )}
              <div>
                {team.length === 0 ? <p className="consult__muted">Chưa có tư vấn viên — lead sẽ chuyển sang showroom khác cùng thành phố.</p> : team.map(member)}
              </div>
              <footer>
                <span>{team.filter((c) => c.active).length} tư vấn viên đang hoạt động</span>
                <Link to={`/staff/leads?showroom=${encodeURIComponent(s.id)}`}>Xem lead</Link>
              </footer>
            </article>
          );
        })}
      </div>

      {unassigned.length > 0 && (
        <section className="consult__panel">
          <h3>Chưa gán showroom</h3>
          <p className="consult__panel-sub">Tài khoản chưa thuộc showroom nào chỉ nhận lead khi không còn tư vấn viên phù hợp.</p>
          {unassigned.map(member)}
        </section>
      )}
    </div>
  );
}
