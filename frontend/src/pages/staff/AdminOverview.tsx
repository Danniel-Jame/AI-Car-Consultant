/**
 * Admin dashboard: what needs an admin now, then the 30-day picture —
 * KPIs, trend, lead stages, performance per showroom (pick one to see its
 * stages and team), consultants and lead sources as their own sections, and
 * the models gaining interest. Leads are consultation calls, so performance is
 * measured in completed consultations and high-potential customers, not sales.
 * Data: /admin/analytics/overview, /admin/analytics/vehicles, /admin/leads,
 * /admin/test-drives.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAsyncRetry } from 'react-use';
import { fetchAdminLeads, fetchAdminTestDrives, fetchSystemOverview, fetchVehicleTrends } from '../../api/adminApi';
import { apiErrorMessage } from '../../lib/api';
import { LEAD_STAGES, leadStage } from '../../lib/consultantTheme';
import { leadStatusT } from '../../lib/consultantLabels';
import { StageStrip } from '../../components/staff/StageStrip';
import { leadSourceT, timeSlotLabelT } from '../../lib/slots';
import { toUILang } from '../../lib/format';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';
import { RankedBars, StatusDonut, TrendChart } from '../../components/consultant/ConsultantCharts';
import { useStaffLive } from '../../components/staff/useStaffLive';
import './staffPages.css';

const DAY_MS = 86_400_000;
const pct = (value: number) => `${Math.round(value * 100)}%`;

function localIso(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function age(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours} giờ` : `${Math.round(hours / 24)} ngày`;
}

interface AttentionGroup {
  key: string;
  title: string;
  items: Array<{ id: string; to: string; title: string; meta: string }>;
  more: string;
}

export function AdminOverview() {
  const { t, i18n } = useTranslation();
  const lang = toUILang(i18n.language);
  const locale = lang === 'en' ? 'en-US' : 'vi-VN';
  const [showroomId, setShowroomId] = useState('');
  const overview = useAsyncRetry(() => fetchSystemOverview(30), []);
  const trends = useAsyncRetry(() => fetchVehicleTrends(30), []);
  const leads = useAsyncRetry(() => fetchAdminLeads(), []);
  const pending = useAsyncRetry(() => fetchAdminTestDrives('requested'), []);
  useStaffLive(() => { overview.retry(); trends.retry(); leads.retry(); pending.retry(); });

  if (overview.loading && !overview.value) return <Spinner label="Đang tổng hợp số liệu…" />;
  if (overview.error || !overview.value) {
    return (
      <EmptyState
        title="Không tải được số liệu"
        description={overview.error ? apiErrorMessage(overview.error) : undefined}
        action={<Button variant="primary" onClick={overview.retry}>{t('common.retry')}</Button>}
      />
    );
  }

  const o = overview.value;
  const f = o.funnel;
  const total = Object.values(o.status_counts).reduce((a, b) => a + b, 0);
  const working = (o.status_counts.claimed ?? 0) + (o.status_counts.consulted ?? 0);
  const completion = total ? (o.status_counts.completed ?? 0) / total : 0;

  const now = Date.now();
  const allLeads = leads.value ?? [];
  const unclaimed = allLeads.filter((l) => !l.consultant_id && leadStage(l.status) === 'new')
    .sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at));
  const uncontacted = allLeads.filter((l) => l.consultant_id && leadStage(l.status) === 'claimed' && now - +new Date(l.updated_at) > DAY_MS)
    .sort((a, b) => +new Date(a.updated_at) - +new Date(b.updated_at));
  const soon = localIso(new Date(now + DAY_MS));
  const unconfirmed = (pending.value ?? []).filter((d) => d.requested_date <= soon)
    .sort((a, b) => a.requested_date.localeCompare(b.requested_date));
  const attention: AttentionGroup[] = [
    {
      key: 'unclaimed', title: 'Lead chưa có người nhận', more: '/staff/leads?consultant=none&status=new',
      items: unclaimed.map((l) => ({ id: l.lead_id, to: `/staff/leads/${l.lead_id}`, title: l.name, meta: `${l.area ?? l.showroom_name ?? 'Chưa chọn showroom'} · chờ ${age(l.created_at)}` })),
    },
    {
      key: 'uncontacted', title: 'Đã nhận quá 24 giờ chưa gọi', more: '/staff/leads?status=claimed',
      items: uncontacted.map((l) => ({ id: l.lead_id, to: `/staff/leads/${l.lead_id}`, title: l.name, meta: `${l.consultant_name ?? ''} · ${age(l.updated_at)}` })),
    },
    {
      key: 'drives', title: 'Lái thử sắp tới chưa xác nhận', more: '/staff/test-drives',
      items: unconfirmed.map((d) => ({
        id: d.id, to: `/staff/leads/${d.lead_id}`, title: `${d.customer_name} · ${d.vehicle_name}`,
        meta: [new Date(`${d.requested_date}T00:00:00`).toLocaleDateString(locale), timeSlotLabelT(d.preferred_time, t, lang), d.showroom_name].filter(Boolean).join(' · '),
      })),
    },
  ];
  const attentionTotal = attention.reduce((sum, g) => sum + g.items.length, 0);

  const kpis = [
    { icon: '📥', label: 'Tổng lead', value: total, note: `${working} đang tư vấn` },
    { icon: '⏳', label: 'Chưa có người nhận', value: unclaimed.length, note: 'Cần phân công', alert: unclaimed.length > 0 },
    { icon: '🏁', label: 'Tỷ lệ hoàn tất', value: pct(completion), note: `${o.status_counts.completed ?? 0} lead đã hoàn tất` },
    { icon: '🔥', label: 'Khách tiềm năng cao', value: f.classifications?.hot ?? 0, note: `${f.classifications?.considering ?? 0} đang cân nhắc` },
    { icon: '🚗', label: 'Lịch lái thử', value: f.test_drive_requests, note: `${f.drives_by_status?.completed ?? 0} đã lái thử` },
    { icon: '👤', label: 'Khách hàng', value: o.customers, note: 'Tài khoản đã đăng ký' },
  ];
  const donut = LEAD_STAGES.map((s) => ({ key: s.key, label: leadStatusT(s.key, t), value: o.status_counts[s.key] ?? 0, color: s.color }));
  const sourceTotal = Object.values(o.sources).reduce((a, b) => a + b, 0);
  const sources = Object.entries(o.sources).sort((a, b) => b[1] - a[1]).map(([key, value]) => ({ key, label: leadSourceT(key, t), value }));
  const leaderboard = [...o.consultants]
    .filter((c) => !showroomId || c.showroom_id === showroomId)
    .sort((a, b) => b.completed - a.completed || b.hot - a.hot || b.total - a.total);
  const selected = o.showrooms.find((s) => s.id === showroomId);
  const rising = (trends.value?.vehicles ?? []).filter((v) => v.change > 0).sort((a, b) => b.change - a.change).slice(0, 3);
  const topModels = (trends.value?.vehicles ?? []).filter((v) => v.leads > 0).slice(0, 6);

  return (
    <div className="consult__page">
      <header className="consult__page-head consult__page-head--row">
        <h1>{t('staff.dashboard')}</h1>
        <Link to="/staff/trends"><Button variant="secondary">{t('staff.trends')}</Button></Link>
      </header>

      <section className="ctasks" aria-labelledby="attention-title">
        <header className="ctasks__head">
          <h2 id="attention-title">Cần xử lý</h2>
          <span className={`ctasks__total${attentionTotal === 0 ? ' is-clear' : ''}`}>{attentionTotal === 0 ? 'Không có việc tồn' : `${attentionTotal} việc`}</span>
        </header>
        <div className="ctasks__grid">
          {attention.map((g) => (
            <article key={g.key} className={`ctasks__card ctasks__card--${g.items.length ? 'urgent' : 'clear'}`}>
              <div className="ctasks__card-head">
                <div><h3>{g.title}</h3></div>
                <strong className="ctasks__count tnum">{g.items.length}</strong>
              </div>
              {g.items.length === 0 ? (
                <p className="ctasks__empty">Không có.</p>
              ) : (
                <ul className="ctasks__list">
                  {g.items.slice(0, 4).map((item) => (
                    <li key={item.id}>
                      <Link to={item.to}>{item.title}</Link>
                      <small>{item.meta}</small>
                    </li>
                  ))}
                </ul>
              )}
              {g.items.length > 0 && <Link className="ctasks__more" to={g.more}>Xem tất cả →</Link>}
            </article>
          ))}
        </div>
      </section>

      <div className="ov-kpis">
        {kpis.map((k) => (
          <div key={k.label} className={`ov-kpi${k.alert ? ' is-alert' : ''}`}>
            <span className="ov-kpi__icon" aria-hidden="true">{k.icon}</span>
            <small>{k.label}</small>
            <strong className="tnum">{k.value}</strong>
            {k.note && <span className="ov-kpi__note">{k.note}</span>}
          </div>
        ))}
      </div>

      <div className="consult__dashboard-grid">
        <section className="consult__panel">
          <h3>Lead và lái thử 30 ngày</h3>
          <TrendChart data={o.trend} />
        </section>
        <section className="consult__panel">
          <h3>Trạng thái lead</h3>
          <StatusDonut data={donut} centerLabel="lead" />
        </section>
      </div>

      <div className="consult__dashboard-grid">
        <section className="consult__panel">
          <h3>Dòng xe được quan tâm (30 ngày)</h3>
          <RankedBars data={topModels.map((v) => ({ label: v.name, value: v.leads }))} unit="lead" color="#2a78d6" />
        </section>
        <section className="consult__panel">
          <h3>Đang tăng so với 30 ngày trước</h3>
          {rising.length === 0 ? <p className="consult__muted">Không có dòng xe tăng.</p> : (
            <ol className="vt-movers">
              {rising.map((v) => (
                <li key={v.vehicle_id}>
                  <Link to={`/staff/leads?vehicle=${encodeURIComponent(v.vehicle_id)}`}>{v.name}</Link>
                  <span className="tnum">{v.previous_leads} → {v.leads}</span>
                  <span className="vt-change vt-change--up">▲ +{v.change}</span>
                </li>
              ))}
            </ol>
          )}
          <Link className="ctasks__more" to="/staff/trends">Xem xu hướng chi tiết →</Link>
        </section>
      </div>

      <section className="consult__panel ov-showrooms">
        <div className="ov-head">
          <h3>Hiệu suất theo showroom</h3>
          <div className="st-tabs" role="group" aria-label="Chọn showroom">
            <button type="button" aria-pressed={!showroomId} onClick={() => setShowroomId('')}>Tất cả</button>
            {o.showrooms.map((s) => (
              <button key={s.id} type="button" aria-pressed={showroomId === s.id} onClick={() => setShowroomId(s.id)}>{s.name}</button>
            ))}
          </div>
        </div>

        {!selected ? (
          <div className="consult__table-wrapper st-flat">
            <table className="consult__table ov-table">
              <thead>
                <tr><th>Showroom</th><th>Khu vực</th><th className="tnum">Tư vấn viên</th><th className="tnum">Lead</th><th className="tnum">Đang tư vấn</th><th className="tnum">Hoàn tất</th><th className="tnum">Tiềm năng cao</th><th className="tnum">Lái thử</th><th className="tnum">Tỷ lệ hoàn tất</th></tr>
              </thead>
              <tbody>
                {o.showrooms.map((s) => (
                  <tr key={s.id}>
                    <td><button type="button" className="ov-link" onClick={() => setShowroomId(s.id)}>{s.name}</button></td>
                    <td>{s.city_name}</td>
                    <td className="tnum">{s.consultants}</td>
                    <td className="tnum">{s.total}</td>
                    <td className="tnum">{s.claimed + s.consulted}</td>
                    <td className="tnum">{s.completed}</td>
                    <td className="tnum">{s.hot}</td>
                    <td className="tnum">{s.test_drives}</td>
                    <td className="tnum"><strong>{pct(s.completion_rate)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="ov-showroom">
            <div className="ov-showroom__head">
              <div>
                <span className="st-chip">{selected.city_name}</span>
                <h4>{selected.name}</h4>
              </div>
              <div className="ov-showroom__links">
                <Link to={`/staff/team/${encodeURIComponent(selected.id)}`}>Trang showroom →</Link>
                <Link to={`/staff/leads?showroom=${encodeURIComponent(selected.id)}`}>Xem lead →</Link>
              </div>
            </div>
            <dl className="ov-showroom__stats">
              <div><dt>Lead</dt><dd className="tnum">{selected.total}</dd></div>
              <div><dt>Chưa có người nhận</dt><dd className="tnum">{selected.new}</dd></div>
              <div><dt>Đang tư vấn</dt><dd className="tnum">{selected.claimed + selected.consulted}</dd></div>
              <div><dt>Hoàn tất</dt><dd className="tnum">{selected.completed}</dd></div>
              <div><dt>Tiềm năng cao</dt><dd className="tnum">{selected.hot}</dd></div>
              <div><dt>Lái thử</dt><dd className="tnum">{selected.test_drives}</dd></div>
              <div><dt>Tỷ lệ hoàn tất</dt><dd className="tnum">{pct(selected.completion_rate)}</dd></div>
            </dl>
            <StageStrip s={selected} />
          </div>
        )}
      </section>

      <section className="consult__panel">
        <div className="ov-head">
          <h3>Tư vấn viên{selected ? ` · ${selected.name}` : ''}</h3>
          <span className="consult__muted">Xếp theo số lead hoàn tất</span>
        </div>
        {leaderboard.length === 0 ? <p className="consult__muted">Showroom chưa có tư vấn viên.</p> : (
          <div className="consult__table-wrapper st-flat">
            <table className="consult__table ov-table">
              <thead>
                <tr><th>#</th><th>Tư vấn viên</th><th>Showroom</th><th className="tnum">Lead</th><th className="tnum">Đang tư vấn</th><th className="tnum">Hoàn tất</th><th className="tnum">Tiềm năng cao</th><th className="tnum">Có lái thử</th><th className="tnum">Tỷ lệ hoàn tất</th></tr>
              </thead>
              <tbody>
                {leaderboard.map((c, i) => (
                  <tr key={c.id}>
                    <td className="tnum">{i + 1}</td>
                    <td><Link to={`/staff/leads?consultant=${encodeURIComponent(c.id)}`}><strong>{c.name}</strong></Link></td>
                    <td>{c.showroom_name ?? '—'}</td>
                    <td className="tnum">{c.total}</td>
                    <td className="tnum">{c.claimed + c.consulted}</td>
                    <td className="tnum">{c.completed}</td>
                    <td className="tnum">{c.hot}</td>
                    <td className="tnum">{c.test_drive_confirmed}</td>
                    <td className="tnum"><strong>{pct(c.completion_rate)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="consult__panel">
        <div className="ov-head">
          <h3>Nguồn lead</h3>
          <span className="consult__muted tnum">{sourceTotal} lead</span>
        </div>
        <ul className="ov-sources">
          {sources.map((s) => (
            <li key={s.key}>
              <span className="ov-sources__label">{s.label}</span>
              <span className="ov-sources__bar"><span style={{ width: `${sourceTotal ? (s.value / sourceTotal) * 100 : 0}%` }} /></span>
              <strong className="tnum">{s.value}</strong>
              <small className="tnum">{sourceTotal ? pct(s.value / sourceTotal) : '—'}</small>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
