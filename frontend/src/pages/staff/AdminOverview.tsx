/**
 * Admin dashboard: system funnel, showroom and consultant performance,
 * lead sources and routing health — all from /admin/analytics/overview.
 */
import { Link } from 'react-router-dom';
import { useAsyncRetry } from 'react-use';
import { fetchSystemOverview } from '../../api/adminApi';
import { apiErrorMessage } from '../../lib/api';
import { LEAD_STAGES } from '../../lib/consultantTheme';
import { ASSIGNMENT_REASON_LABELS, LEAD_SOURCE_LABELS } from '../../lib/slots';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';
import { RankedBars, StatusDonut, TrendChart } from '../../components/consultant/ConsultantCharts';
import './staffPages.css';

const pct = (value: number) => `${Math.round(value * 100)}%`;

export function AdminOverview({ analytics = false }: { analytics?: boolean }) {
  const overview = useAsyncRetry(() => fetchSystemOverview(30), []);

  if (overview.loading && !overview.value) return <Spinner label="Đang tổng hợp số liệu hệ thống…" />;
  if (overview.error || !overview.value) {
    return (
      <EmptyState
        title="Không tải được số liệu"
        description={overview.error ? apiErrorMessage(overview.error) : undefined}
        action={<Button variant="primary" onClick={overview.retry}>Thử lại</Button>}
      />
    );
  }

  const o = overview.value;
  const f = o.funnel;
  const total = Object.values(o.status_counts).reduce((a, b) => a + b, 0);
  const open = (o.status_counts.new ?? 0) + (o.status_counts.contacted ?? 0) + (o.status_counts.qualified ?? 0);
  const conversion = total ? (o.status_counts.converted ?? 0) / total : 0;
  const kpis = [
    { label: 'Tổng lead', value: total, note: `${open} lead đang mở` },
    { label: 'Chưa phân bổ', value: o.unassigned_leads, note: o.unassigned_leads ? 'Cần phân công ngay' : 'Tất cả đã có người phụ trách', alert: o.unassigned_leads > 0 },
    { label: 'Tỷ lệ chuyển đổi', value: pct(conversion), note: `${o.status_counts.converted ?? 0} lead đã chốt` },
    { label: 'Lịch lái thử', value: f.test_drive_requests, note: `${f.drives_by_status?.requested ?? 0} chờ xác nhận · ${f.drives_by_status?.completed ?? 0} hoàn thành` },
    { label: 'Khách hàng', value: o.customers, note: `${f.conversations} hội thoại có nhu cầu` },
  ];
  const donut = LEAD_STAGES.map((s) => ({ key: s.key, label: s.label, value: o.status_counts[s.key] ?? 0, color: s.color }));
  const sources = Object.entries(o.sources).map(([key, value]) => ({ label: LEAD_SOURCE_LABELS[key] ?? key, value }));
  const reasons = Object.entries(o.assignment_reasons).map(([key, value]) => ({ label: ASSIGNMENT_REASON_LABELS[key] ?? key, value }));
  const leaderboard = [...o.consultants].sort((a, b) => b.converted - a.converted || b.conversion_rate - a.conversion_rate || b.total - a.total);
  // Lead handling funnel: every step is a share of all leads (sources differ, so no step-to-step ratio).
  const reached = (o.status_counts.contacted ?? 0) + (o.status_counts.qualified ?? 0) + (o.status_counts.converted ?? 0);
  const funnelSteps = [
    { label: 'Lead tiếp nhận', value: total },
    { label: 'Đã liên hệ', value: reached },
    { label: 'Có lịch lái thử', value: f.leads_with_test_drive },
    { label: 'Chốt bán', value: o.status_counts.converted ?? 0 },
  ];
  const funnelMax = Math.max(1, ...funnelSteps.map((s) => s.value));

  return (
    <div className="consult__page">
      <header className="consult__page-head consult__page-head--row">
        <div>
          <h1>{analytics ? 'Phân tích hệ thống' : 'Bảng điều khiển hệ thống'}</h1>
          <p>Số liệu 30 ngày gần nhất trên toàn bộ showroom. Lead được phân bổ tự động theo showroom khách chọn.</p>
        </div>
        <Link to="/staff/leads"><Button variant="secondary">Quản lý lead</Button></Link>
      </header>

      <div className="consult__cards">
        {kpis.map((k) => (
          <div key={k.label} className={`consult__card${k.alert ? ' st-kpi--alert' : ''}`}>
            <small>{k.label}</small>
            <strong>{k.value}</strong>
            <span className="consult__card-note">{k.note}</span>
          </div>
        ))}
      </div>

      <div className="consult__dashboard-grid">
        <section className="consult__panel">
          <h3>Xu hướng 30 ngày</h3>
          <p className="consult__panel-sub">Lead mới và yêu cầu lái thử mỗi ngày, toàn hệ thống.</p>
          <TrendChart data={o.trend} />
        </section>
        <section className="consult__panel">
          <h3>Trạng thái lead</h3>
          <StatusDonut data={donut} centerLabel="lead" />
        </section>
      </div>

      <section className="consult__panel">
        <h3>Phễu xử lý lead</h3>
        <p className="consult__panel-sub">Tỷ lệ trên tổng số lead. {f.conversations} khách đã trò chuyện với trợ lý AI, {f.conversations_with_lead} trong số đó để lại yêu cầu.</p>
        <ol className="st-funnel">
          {funnelSteps.map((step, i) => (
            <li key={step.label}>
              <span className="st-funnel__label">{step.label}</span>
              <span className="st-funnel__bar"><span style={{ width: `${(step.value / funnelMax) * 100}%` }} /></span>
              <strong className="tnum">{step.value}</strong>
              <small className="tnum">{i === 0 ? '' : total ? pct(step.value / total) : '—'}</small>
            </li>
          ))}
        </ol>
      </section>

      <section className="consult__section">
        <h2>Hiệu suất theo showroom</h2>
        <div className="st-showrooms">
          {o.showrooms.map((s) => (
            <article key={s.id} className="st-showroom">
              <header>
                <span className="st-chip">{s.city_name}</span>
                <h3>{s.name}</h3>
              </header>
              <dl>
                <div><dt>Lead</dt><dd className="tnum">{s.total}</dd></div>
                <div><dt>Đang mở</dt><dd className="tnum">{s.open}</dd></div>
                <div><dt>Lái thử</dt><dd className="tnum">{s.test_drives}</dd></div>
                <div><dt>Chuyển đổi</dt><dd className="tnum">{pct(s.conversion_rate)}</dd></div>
              </dl>
              <footer>
                <span>{s.consultants} tư vấn viên</span>
                <Link to={`/staff/leads?showroom=${encodeURIComponent(s.id)}`}>Xem lead</Link>
              </footer>
            </article>
          ))}
        </div>
        {o.unrouted.total > 0 && (
          <p className="consult__muted">{o.unrouted.total} lead chưa gắn showroom (đến từ trợ lý AI hoặc yêu cầu tư vấn không chọn showroom).</p>
        )}
      </section>

      <div className="consult__dashboard-grid consult__dashboard-grid--analytics">
        <section className="consult__panel">
          <h3>Bảng xếp hạng tư vấn viên</h3>
          <div className="consult__table-wrapper st-flat">
            <table className="consult__table">
              <thead>
                <tr><th>#</th><th>Tư vấn viên</th><th>Showroom</th><th>Lead</th><th>Đang mở</th><th>Chốt</th><th>Tỷ lệ</th></tr>
              </thead>
              <tbody>
                {leaderboard.map((c, i) => (
                  <tr key={c.id}>
                    <td className="tnum">{i + 1}</td>
                    <td><strong>{c.name}</strong></td>
                    <td>{c.showroom_name ?? '—'}</td>
                    <td className="tnum">{c.total}</td>
                    <td className="tnum">{c.open}</td>
                    <td className="tnum">{c.converted}</td>
                    <td className="tnum">{pct(c.conversion_rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="consult__panel">
          <h3>Nguồn lead</h3>
          <RankedBars data={sources} unit="lead" color="#0a0a0a" />
          <h3 style={{ marginTop: 22 }}>Cách phân bổ</h3>
          <RankedBars data={reasons} unit="lead" color="#146cff" />
        </section>
      </div>

      {(f.top_vehicles ?? []).length > 0 && (
        <section className="consult__panel">
          <h3>Dòng xe được quan tâm nhất</h3>
          <RankedBars data={(f.top_vehicles ?? []).map((v) => ({ label: v.name, value: v.leads }))} unit="lead" color="#0a0a0a" />
        </section>
      )}
    </div>
  );
}
