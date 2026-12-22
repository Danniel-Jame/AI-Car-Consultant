/** Recharts building blocks for the consultant CRM (status donut, 30-day trend, ranked bars). */
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface Slice {
  key: string;
  label: string;
  value: number;
  color: string;
}

/** Share of a whole (lead or test-drive stages) with the total in the centre. */
export function StatusDonut({ data, centerLabel }: { data: Slice[]; centerLabel: string }) {
  const total = data.reduce((sum, s) => sum + s.value, 0);
  if (total === 0) return <p className="consult__muted">Chưa có dữ liệu trong phạm vi tài khoản của bạn.</p>;
  return (
    <div className="cchart-donut">
      <div className="cchart-donut__plot">
        <ResponsiveContainer width="100%" height={220}>
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="label" innerRadius={62} outerRadius={92} paddingAngle={2} stroke="none">
              {data.map((s) => <Cell key={s.key} fill={s.color} />)}
            </Pie>
            <Tooltip formatter={(value) => [`${value}`, '']} separator="" />
          </PieChart>
        </ResponsiveContainer>
        <div className="cchart-donut__center" aria-hidden="true">
          <strong>{total}</strong>
          <small>{centerLabel}</small>
        </div>
      </div>
      {/* Legend doubles as the accessible table of values. */}
      <ul className="cchart-legend">
        {data.map((s) => (
          <li key={s.key}>
            <span className="cchart-legend__dot" style={{ background: s.color }} />
            <span>{s.label}</span>
            <strong className="tnum">{s.value}</strong>
            <small className="tnum">{Math.round((s.value / total) * 100)}%</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface TrendPoint {
  date: string;
  leads: number;
  test_drives: number;
}

const dayLabel = (iso: string) => {
  const [, m, d] = iso.split('-');
  return `${Number(d)}/${Number(m)}`;
};

/** New leads and test-drive requests per day (counts per day, so columns rather than a curve). */
export function TrendChart({ data }: { data: TrendPoint[] }) {
  if (data.every((p) => p.leads === 0 && p.test_drives === 0)) {
    return <p className="consult__muted">Chưa có lead hay lịch lái thử mới trong giai đoạn này.</p>;
  }
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }} barGap={1}>
        <CartesianGrid stroke="#eef2f7" vertical={false} />
        <XAxis dataKey="date" tickFormatter={dayLabel} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} minTickGap={18} />
        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
        <Tooltip labelFormatter={(label) => `Ngày ${dayLabel(String(label))}`} cursor={{ fill: '#f1f5f9' }} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="leads" name="Lead mới" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={14} />
        <Bar dataKey="test_drives" name="Yêu cầu lái thử" fill="#16a34a" radius={[4, 4, 0, 0]} maxBarSize={14} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Ranked horizontal bars (top vehicles, explored parts). */
export function RankedBars({ data, unit, color = '#2563eb' }: { data: Array<{ label: string; value: number }>; unit: string; color?: string }) {
  if (data.length === 0) return <p className="consult__muted">Chưa có dữ liệu.</p>;
  return (
    <ResponsiveContainer width="100%" height={Math.max(120, data.length * 38)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 28, left: 8, bottom: 0 }}>
        <CartesianGrid stroke="#eef2f7" horizontal={false} />
        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
        <YAxis type="category" dataKey="label" width={120} tick={{ fontSize: 12, fill: '#334155' }} tickLine={false} axisLine={false} />
        <Tooltip formatter={(value) => [`${value} ${unit}`, '']} separator="" cursor={{ fill: '#f1f5f9' }} />
        <Bar dataKey="value" fill={color} radius={[0, 6, 6, 0]} barSize={18} label={{ position: 'right', fontSize: 12, fill: '#0f172a' }} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Stage-by-stage funnel as descending bars, each coloured by its stage. */
export function StageBars({ data }: { data: Slice[] }) {
  const total = data.reduce((sum, s) => sum + s.value, 0);
  if (total === 0) return <p className="consult__muted">Chưa có dữ liệu trong phạm vi tài khoản của bạn.</p>;
  return (
    <ResponsiveContainer width="100%" height={data.length * 44}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 32, left: 8, bottom: 0 }}>
        <XAxis type="number" hide allowDecimals={false} />
        <YAxis type="category" dataKey="label" width={110} tick={{ fontSize: 12, fill: '#334155' }} tickLine={false} axisLine={false} />
        <Tooltip formatter={(value) => [`${value}`, '']} separator="" cursor={{ fill: '#f8fafc' }} />
        <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={22} label={{ position: 'right', fontSize: 12, fill: '#0f172a' }}>
          {data.map((s) => <Cell key={s.key} fill={s.color} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
