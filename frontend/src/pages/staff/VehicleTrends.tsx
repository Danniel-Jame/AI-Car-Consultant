/**
 * Admin "Xu hướng dòng xe": which models customers ask about more or less,
 * this period against the one before, with test drives and closed sales per
 * model. Data: GET /admin/analytics/vehicles.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAsyncRetry } from 'react-use';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fetchVehicleTrends } from '../../api/adminApi';
import { apiErrorMessage } from '../../lib/api';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';
import { useStaffLive } from '../../components/staff/useStaffLive';
import type { VehicleTrendItem } from '../../types/api';
import './staffPages.css';

const PERIODS = [7, 30, 90] as const;
// Validated categorical order (dataviz reference palette, light surface); colour follows the model.
const SERIES = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4'];
const CURRENT = '#2a78d6';
const PREVIOUS = '#86b6ef';

const pct = (value: number) => `${Math.round(value * 100)}%`;
const shortDate = (iso: string) => {
  const [, m, d] = iso.split('-');
  return `${Number(d)}/${Number(m)}`;
};

/** ▲ / ▼ with the number, so direction never relies on colour alone. */
function Change({ item }: { item: Pick<VehicleTrendItem, 'change' | 'change_rate'> }) {
  if (item.change === 0) return <span className="vt-change vt-change--flat">— 0</span>;
  const up = item.change > 0;
  const rate = item.change_rate === null ? 'mới' : `${up ? '+' : ''}${Math.round(item.change_rate * 100)}%`;
  return (
    <span className={`vt-change vt-change--${up ? 'up' : 'down'}`}>
      {up ? '▲' : '▼'} {up ? '+' : ''}{item.change} <small>({rate})</small>
    </span>
  );
}

function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  const w = 88;
  const h = 26;
  const step = values.length > 1 ? w / (values.length - 1) : w;
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${(h - 3 - (v / max) * (h - 6)).toFixed(1)}`).join(' ');
  return (
    <svg className="vt-spark" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function VehicleTrends() {
  const { t } = useTranslation();
  const [days, setDays] = useState<number>(30);
  const data = useAsyncRetry(() => fetchVehicleTrends(days), [days]);
  useStaffLive(() => data.retry());

  const view = useMemo(() => {
    const d = data.value;
    if (!d) return null;
    const active = d.vehicles.filter((v) => v.leads > 0 || v.previous_leads > 0);
    const rising = [...active].filter((v) => v.change > 0).sort((a, b) => b.change - a.change).slice(0, 3);
    const falling = [...active].filter((v) => v.change < 0).sort((a, b) => a.change - b.change).slice(0, 3);
    const compare = active.slice(0, 8).map((v) => ({ name: v.name, current: v.leads, previous: v.previous_leads }));
    const top = d.vehicles.filter((v) => v.leads > 0).slice(0, SERIES.length);
    const series = d.bucket_starts.map((start, i) => ({
      bucket: d.bucket_days === 1 ? shortDate(start) : `Từ ${shortDate(start)}`,
      ...Object.fromEntries(top.map((v) => [v.vehicle_id, v.series[i] ?? 0])),
    }));
    const totalChange = d.totals.leads - d.totals.previous_leads;
    return { d, active, rising, falling, compare, top, series, totalChange };
  }, [data.value]);

  const header = (
    <header className="consult__page-head consult__page-head--row">
      <h1>{t('staff.trends')}</h1>
      <div className="st-tabs" role="group" aria-label="Khoảng thời gian">
        {PERIODS.map((p) => (
          <button key={p} type="button" aria-pressed={days === p} onClick={() => setDays(p)}>{p} ngày</button>
        ))}
      </div>
    </header>
  );

  if (data.loading && !data.value) return <div className="consult__page">{header}<Spinner label="Đang tổng hợp xu hướng…" /></div>;
  if (data.error || !view) {
    return (
      <div className="consult__page">
        {header}
        <EmptyState
          title="Không tải được số liệu"
          description={data.error ? apiErrorMessage(data.error) : undefined}
          action={<Button variant="primary" onClick={data.retry}>{t('common.retry')}</Button>}
        />
      </div>
    );
  }

  const { d, active, rising, falling, compare, top, series, totalChange } = view;
  const leader = d.vehicles[0];
  const periodLabel = `${shortDate(d.period.start)} – ${shortDate(d.period.end)}`;
  const previousLabel = `${shortDate(d.previous_period.start)} – ${shortDate(d.previous_period.end)}`;

  return (
    <div className="consult__page">
      {header}

      <div className="consult__cards">
        <div className="consult__card">
          <small>Lead theo dòng xe</small>
          <strong className="tnum">{d.totals.leads}</strong>
          <span className="consult__card-note">
            <Change item={{ change: totalChange, change_rate: d.totals.previous_leads ? totalChange / d.totals.previous_leads : null }} /> so với {previousLabel}
          </span>
        </div>
        <div className="consult__card">
          <small>Được quan tâm nhất</small>
          <strong>{leader && leader.leads > 0 ? leader.name : '—'}</strong>
          <span className="consult__card-note">{leader && leader.leads > 0 ? `${leader.leads} lead · ${pct(leader.share)} tổng số` : 'Chưa có lead'}</span>
        </div>
        <div className="consult__card">
          <small>Lái thử</small>
          <strong className="tnum">{d.totals.test_drives}</strong>
          <span className="consult__card-note">{periodLabel}</span>
        </div>
        <div className="consult__card">
          <small>Hoàn tất tư vấn</small>
          <strong className="tnum">{d.totals.completed}</strong>
          <span className="consult__card-note">{d.totals.leads ? `${pct(d.totals.completed / d.totals.leads)} lead của kỳ` : '—'}</span>
        </div>
      </div>

      <div className="consult__dashboard-grid">
        <section className="consult__panel">
          <h3>Đang tăng</h3>
          {rising.length === 0 ? <p className="consult__muted">Không có dòng xe tăng.</p> : (
            <ol className="vt-movers">
              {rising.map((v) => (
                <li key={v.vehicle_id}>
                  <Link to={`/staff/leads?vehicle=${encodeURIComponent(v.vehicle_id)}`}>{v.name}</Link>
                  <span className="tnum">{v.previous_leads} → {v.leads}</span>
                  <Change item={v} />
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className="consult__panel">
          <h3>Đang giảm</h3>
          {falling.length === 0 ? <p className="consult__muted">Không có dòng xe giảm.</p> : (
            <ol className="vt-movers">
              {falling.map((v) => (
                <li key={v.vehicle_id}>
                  <Link to={`/staff/leads?vehicle=${encodeURIComponent(v.vehicle_id)}`}>{v.name}</Link>
                  <span className="tnum">{v.previous_leads} → {v.leads}</span>
                  <Change item={v} />
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <section className="consult__panel">
        <h3>Lead theo dòng xe: kỳ này và kỳ trước</h3>
        {compare.length === 0 ? <p className="consult__muted">Chưa có dữ liệu.</p> : (
          <ResponsiveContainer width="100%" height={Math.max(160, compare.length * 46)}>
            <BarChart data={compare} layout="vertical" margin={{ top: 0, right: 28, left: 8, bottom: 0 }} barGap={2}>
              <CartesianGrid stroke="#eef2f7" horizontal={false} />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
              <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 12, fill: '#334155' }} tickLine={false} axisLine={false} />
              <Tooltip cursor={{ fill: '#f1f5f9' }} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="current" name={`Kỳ này (${periodLabel})`} fill={CURRENT} radius={[0, 4, 4, 0]} barSize={14} label={{ position: 'right', fontSize: 11, fill: '#0f172a' }} />
              <Bar dataKey="previous" name={`Kỳ trước (${previousLabel})`} fill={PREVIOUS} radius={[0, 4, 4, 0]} barSize={14} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </section>

      {top.length > 0 && (
        <section className="consult__panel">
          <h3>Lead của {top.length} dòng xe dẫn đầu, mỗi {d.bucket_days === 1 ? 'ngày' : `${d.bucket_days} ngày`}</h3>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={series} margin={{ top: 8, right: 16, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="#eef2f7" vertical={false} />
              <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
              <Tooltip />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              {top.map((v, i) => (
                <Line key={v.vehicle_id} type="linear" dataKey={v.vehicle_id} name={v.name} stroke={SERIES[i]} strokeWidth={2}
                  dot={{ r: 4, strokeWidth: 2, fill: '#fff' }} activeDot={{ r: 5 }} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </section>
      )}

      <section className="consult__section">
        <h2>Chi tiết theo dòng xe</h2>
        {active.length === 0 ? <p className="consult__muted">Chưa có dữ liệu.</p> : (
          <div className="consult__table-wrapper">
            <table className="consult__table">
              <thead>
                <tr>
                  <th>Dòng xe</th>
                  <th className="tnum">Lead</th>
                  <th className="tnum">Kỳ trước</th>
                  <th>Thay đổi</th>
                  <th className="tnum">Tỷ trọng</th>
                  <th className="tnum">Lái thử</th>
                  <th className="tnum">Hoàn tất</th>
                  <th className="tnum">Tỷ lệ hoàn tất</th>
                  <th>Diễn biến</th>
                </tr>
              </thead>
              <tbody>
                {active.map((v) => (
                  <tr key={v.vehicle_id}>
                    <td><Link to={`/staff/leads?vehicle=${encodeURIComponent(v.vehicle_id)}`}><strong>{v.name}</strong></Link></td>
                    <td className="tnum">{v.leads}</td>
                    <td className="tnum">{v.previous_leads}</td>
                    <td><Change item={v} /></td>
                    <td className="tnum">{pct(v.share)}</td>
                    <td className="tnum">{v.test_drives}</td>
                    <td className="tnum">{v.completed}</td>
                    <td className="tnum">{v.leads ? pct(v.completion_rate) : '—'}</td>
                    <td><Sparkline values={v.series} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
