/**
 * Weekly test-drive calendar (Mon–Sun) for the signed-in consultant.
 * Requested drives can be confirmed; scheduled ones completed or cancelled,
 * following the backend TEST_DRIVE_TRANSITIONS.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAsyncRetry } from 'react-use';
import { listTestDrives, scheduleTestDrive, updateTestDriveStatus } from '../../api/leadApi';
import { fetchAdminTestDrives } from '../../api/adminApi';
import { useAuthStore } from '../../store/authStore';
import { timeSlotLabel } from '../../lib/slots';
import { apiErrorMessage } from '../../lib/api';
import { DRIVE_STAGES } from '../../lib/consultantTheme';
import { Spinner } from '../../components/ui/Spinner';
import type { TestDriveQueueItem, TestDriveStatus } from '../../types/api';

const WEEKDAYS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];

function localIso(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function startOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // Monday
  return d;
}

async function loadAllDrives(): Promise<TestDriveQueueItem[]> {
  // The queue endpoint filters by one status; the calendar needs every status.
  const lists = await Promise.all(DRIVE_STAGES.map((s) => listTestDrives(s.key)));
  return lists.flat();
}

export function ConsultantDriveCalendar() {
  // Admins see every showroom read-only; consultants act on their own queue.
  const isAdmin = useAuthStore((s) => s.user?.role === 'admin');
  const drives = useAsyncRetry(() => (isAdmin ? fetchAdminTestDrives() : loadAllDrives()), [isAdmin]);
  const [showroom, setShowroom] = useState('');
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [hidden, setHidden] = useState<Set<TestDriveStatus>>(new Set(['cancelled']));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    return d;
  }), [weekStart]);
  const todayIso = localIso(new Date());
  const showrooms = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of drives.value ?? []) if (d.showroom_id) map.set(d.showroom_id, d.showroom_name ?? d.showroom_id);
    return [...map.entries()];
  }, [drives.value]);
  const all = (drives.value ?? []).filter((d) => !showroom || d.showroom_id === showroom);
  const inWeek = all.filter((d) => d.requested_date >= localIso(days[0]) && d.requested_date <= localIso(days[6]));
  const byDay = (iso: string) => inWeek.filter((d) => d.requested_date === iso && !hidden.has(d.status));
  const countBy = (status: TestDriveStatus) => inWeek.filter((d) => d.status === status).length;
  const awaitingOutside = all.filter((d) => d.status === 'requested' && !inWeek.includes(d)).length;

  const shiftWeek = (weeks: number) => setWeekStart((w) => {
    const next = new Date(w);
    next.setDate(next.getDate() + weeks * 7);
    return next;
  });

  async function act(drive: TestDriveQueueItem, action: 'confirm' | TestDriveStatus) {
    setBusy(drive.id);
    setError(null);
    try {
      if (action === 'confirm') await scheduleTestDrive(drive.id);
      else await updateTestDriveStatus(drive.id, action);
      drives.retry();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  const range = `${days[0].toLocaleDateString('vi-VN', { day: 'numeric', month: 'numeric' })} – ${days[6].toLocaleDateString('vi-VN', { day: 'numeric', month: 'numeric', year: 'numeric' })}`;

  return (
    <div className="consult__page">
      <header className="consult__page-head consult__page-head--row">
        <div>
          <h1>Lịch lái thử</h1>
          <p>{isAdmin
            ? 'Toàn bộ lịch hẹn của các showroom theo tuần. Tư vấn viên phụ trách xác nhận và cập nhật trạng thái.'
            : 'Lịch hẹn theo tuần của các lead bạn phụ trách. Xác nhận, đánh dấu hoàn thành hoặc hủy ngay trên lịch.'}</p>
        </div>
        {isAdmin && showrooms.length > 0 && (
          <select className="consult__select" value={showroom} onChange={(e) => setShowroom(e.target.value)} aria-label="Lọc theo showroom">
            <option value="">Tất cả showroom</option>
            {showrooms.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        )}
        <div className="dcal__nav" role="group" aria-label="Chọn tuần">
          <button type="button" onClick={() => shiftWeek(-1)} aria-label="Tuần trước">‹</button>
          <button type="button" onClick={() => setWeekStart(startOfWeek(new Date()))}>Tuần này</button>
          <button type="button" onClick={() => shiftWeek(1)} aria-label="Tuần sau">›</button>
          <strong className="dcal__range">{range}</strong>
        </div>
      </header>

      <div className="dcal__legend" role="group" aria-label="Lọc theo trạng thái">
        {DRIVE_STAGES.map((s) => (
          <button
            key={s.key}
            type="button"
            aria-pressed={!hidden.has(s.key)}
            className="dcal__chip"
            style={{ '--chip': s.color, '--chip-bg': s.bg } as React.CSSProperties}
            onClick={() => setHidden((prev) => {
              const next = new Set(prev);
              if (next.has(s.key)) next.delete(s.key); else next.add(s.key);
              return next;
            })}
          >
            <span className="dcal__chip-dot" />
            {s.label} <span className="tnum">{countBy(s.key)}</span>
          </button>
        ))}
        {awaitingOutside > 0 && (
          <span className="dcal__outside">{awaitingOutside} lịch chờ xác nhận ở tuần khác</span>
        )}
      </div>

      {error && <p role="alert" className="consult__notice consult__notice--error">{error}</p>}

      {drives.loading && !drives.value ? (
        <Spinner label="Đang tải lịch lái thử…" />
      ) : drives.error ? (
        <p role="alert" className="consult__notice consult__notice--error">{apiErrorMessage(drives.error)}</p>
      ) : (
        <div className="dcal__grid">
          {days.map((day, i) => {
            const iso = localIso(day);
            const items = byDay(iso);
            return (
              <section key={iso} className={`dcal__day${iso === todayIso ? ' is-today' : ''}${iso < todayIso ? ' is-past' : ''}`} aria-label={`${WEEKDAYS[i]} ${day.toLocaleDateString('vi-VN')}`}>
                <header className="dcal__day-head">
                  <span>{WEEKDAYS[i]}</span>
                  <strong>{day.getDate()}/{day.getMonth() + 1}</strong>
                </header>
                <div className="dcal__events">
                  {items.length === 0 && <p className="dcal__none">—</p>}
                  {items.map((d) => {
                    const stage = DRIVE_STAGES.find((s) => s.key === d.status)!;
                    return (
                      <article key={d.id} className="dcal__event" style={{ borderLeftColor: stage.color, background: stage.bg }}>
                        <Link to={`/staff/leads/${d.lead_id}`} className="dcal__who">{d.customer_name}</Link>
                        <span className="dcal__car">{d.vehicle_name} · {d.variant_name}</span>
                        {(d.preferred_time || d.showroom_name || d.preferred_location) && (
                          <span className="dcal__where">{[timeSlotLabel(d.preferred_time), d.showroom_name ?? d.preferred_location].filter(Boolean).join(' · ')}</span>
                        )}
                        <span className="dcal__status" style={{ color: stage.color }}>{stage.label}</span>
                        {!isAdmin && (d.status === 'requested' || d.status === 'scheduled') && (
                          <div className="dcal__actions">
                            {d.status === 'requested' && (
                              <button type="button" disabled={busy === d.id} onClick={() => void act(d, 'confirm')}>Xác nhận</button>
                            )}
                            {d.status === 'scheduled' && (
                              <button type="button" disabled={busy === d.id} onClick={() => void act(d, 'completed')}>Hoàn thành</button>
                            )}
                            <button type="button" className="is-quiet" disabled={busy === d.id} onClick={() => void act(d, 'cancelled')}>Hủy</button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
