/** "Việc cần làm hôm nay": the few actions a consultant should take first, from data already loaded. */
import { Link } from 'react-router-dom';
import type { LeadResponse, TestDriveQueueItem } from '../../types/api';
import { leadStage } from '../../lib/consultantTheme';

const DAY_MS = 86_400_000;
const STALE_QUALIFIED_DAYS = 7;

function localIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface TaskItem {
  id: string;
  to: string;
  title: string;
  meta: string;
}

interface TaskGroup {
  key: string;
  icon: string;
  title: string;
  hint: string;
  tone: 'urgent' | 'today' | 'pending' | 'stale';
  items: TaskItem[];
  more?: { to: string; label: string };
}

export function TodayTasks({ leads, drives, now = new Date() }: {
  leads: LeadResponse[];
  /** Requested + scheduled drives across dates. */
  drives: TestDriveQueueItem[];
  now?: Date;
}) {
  const today = localIso(now);
  const tomorrow = localIso(new Date(now.getTime() + DAY_MS));
  const ago = (iso: string) => Math.floor((now.getTime() - new Date(iso).getTime()) / DAY_MS);

  const overdue = leads
    .filter((l) => l.status === 'new' && now.getTime() - new Date(l.created_at).getTime() > DAY_MS)
    .sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at));
  const upcoming = drives
    .filter((d) => (d.status === 'requested' || d.status === 'scheduled') && (d.requested_date === today || d.requested_date === tomorrow))
    .sort((a, b) => a.requested_date.localeCompare(b.requested_date));
  const awaiting = drives.filter((d) => d.status === 'requested');
  const stale = leads
    .filter((l) => leadStage(l.status) === 'qualified' && ago(l.updated_at) >= STALE_QUALIFIED_DAYS)
    .sort((a, b) => +new Date(a.updated_at) - +new Date(b.updated_at));

  const groups: TaskGroup[] = [
    {
      key: 'overdue', icon: '⏰', tone: 'urgent', title: 'Lead mới quá 24 giờ chưa liên hệ',
      hint: 'Gọi lại sớm để không mất khách.',
      items: overdue.map((l) => ({ id: l.lead_id, to: `/consultant/leads/${l.lead_id}`, title: l.name, meta: `${l.phone} · tạo ${ago(l.created_at)} ngày trước` })),
      more: { to: '/consultant/leads', label: 'Xem danh sách lead' },
    },
    {
      key: 'today', icon: '🚗', tone: 'today', title: 'Lái thử hôm nay & ngày mai',
      hint: 'Chuẩn bị xe và nhắc khách trước giờ hẹn.',
      items: upcoming.map((d) => ({ id: d.id, to: `/consultant/leads/${d.lead_id}`, title: `${d.customer_name} · ${d.vehicle_name}`, meta: `${d.requested_date === today ? 'Hôm nay' : 'Ngày mai'} · ${d.status === 'requested' ? 'chưa xác nhận' : 'đã xếp lịch'}` })),
      more: { to: '/consultant/test-drives', label: 'Mở lịch lái thử' },
    },
    {
      key: 'awaiting', icon: '📅', tone: 'pending', title: 'Lịch lái thử đang chờ xác nhận',
      hint: 'Xác nhận để khách nhận được lịch hẹn.',
      items: awaiting.map((d) => ({ id: d.id, to: `/consultant/leads/${d.lead_id}`, title: `${d.customer_name} · ${d.vehicle_name}`, meta: new Date(`${d.requested_date}T00:00:00`).toLocaleDateString('vi-VN') })),
      more: { to: '/consultant/test-drives', label: 'Xác nhận trên lịch' },
    },
    {
      key: 'stale', icon: '💤', tone: 'stale', title: `Lead tiềm năng ${STALE_QUALIFIED_DAYS}+ ngày chưa cập nhật`,
      hint: 'Chăm sóc lại để chốt hoặc đóng lead.',
      items: stale.map((l) => ({ id: l.lead_id, to: `/consultant/leads/${l.lead_id}`, title: l.name, meta: `cập nhật ${ago(l.updated_at)} ngày trước` })),
      more: { to: '/consultant/pipeline', label: 'Mở pipeline' },
    },
  ];

  const total = groups.reduce((sum, g) => sum + g.items.length, 0);

  return (
    <section className="ctasks" aria-labelledby="ctasks-title">
      <header className="ctasks__head">
        <h2 id="ctasks-title">Việc cần làm hôm nay</h2>
        <span className={`ctasks__total${total === 0 ? ' is-clear' : ''}`}>{total === 0 ? 'Đã xử lý hết 🎉' : `${total} việc`}</span>
      </header>
      <div className="ctasks__grid">
        {groups.map((g) => (
          <article key={g.key} className={`ctasks__card ctasks__card--${g.tone}`}>
            <div className="ctasks__card-head">
              <span className="ctasks__icon" aria-hidden="true">{g.icon}</span>
              <div>
                <h3>{g.title}</h3>
                <p>{g.hint}</p>
              </div>
              <strong className="ctasks__count tnum">{g.items.length}</strong>
            </div>
            {g.items.length === 0 ? (
              <p className="ctasks__empty">Không có việc nào.</p>
            ) : (
              <ul className="ctasks__list">
                {g.items.slice(0, 3).map((item) => (
                  <li key={item.id}>
                    <Link to={item.to}>{item.title}</Link>
                    <small>{item.meta}</small>
                  </li>
                ))}
              </ul>
            )}
            {g.more && g.items.length > 0 && <Link className="ctasks__more" to={g.more.to}>{g.more.label} →</Link>}
          </article>
        ))}
      </div>
    </section>
  );
}
