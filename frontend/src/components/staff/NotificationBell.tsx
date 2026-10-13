/**
 * Top-bar bell for the staff portal. A consultant claims a pooled lead here
 * ("Nhận lead"); once someone has it, everyone else's notice flips to
 * "Đã được … tiếp nhận" live. Admins see every new lead and who took it.
 */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, apiErrorMessage } from '../../lib/api';
import { LEAD_SOURCE_LABELS } from '../../lib/slots';
import type { StaffNotification } from '../../types/api';
import { notificationTitle, type StaffNotificationFeed } from './useStaffNotifications';
import './NotificationBell.css';

function timeAgo(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return 'Vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  return new Date(iso).toLocaleDateString('vi-VN');
}

function Status({ item, isAdmin }: { item: StaffNotification; isAdmin: boolean }) {
  if (item.state === 'mine') return <span className="ntf__chip ntf__chip--mine">Bạn đã tiếp nhận</span>;
  if (item.state === 'taken') return <span className="ntf__chip ntf__chip--taken">Đã được {item.owner_name ?? 'tư vấn viên khác'} tiếp nhận</span>;
  return isAdmin ? <span className="ntf__chip ntf__chip--open">Chưa có người nhận</span> : null;
}

export function NotificationBell({ feed, isAdmin }: { feed: StaffNotificationFeed; isAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; text: string } | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const read = (item: StaffNotification) => {
    if (!item.read_at) void feed.markRead([item.id]).catch(() => undefined);
  };

  async function claim(item: StaffNotification) {
    setBusy(item.id);
    setError(null);
    read(item);
    try {
      await feed.claim(item);
    } catch (err) {
      setError({ id: item.id, text: err instanceof ApiError && err.status === 409 ? err.detail : apiErrorMessage(err) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="ntf" ref={ref}>
      <button
        type="button"
        className="ntf__bell"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={feed.unread > 0 ? `Thông báo, ${feed.unread} chưa đọc` : 'Thông báo'}
        onClick={() => setOpen((v) => !v)}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {feed.unread > 0 && <span className="ntf__count tnum" aria-hidden="true">{feed.unread > 99 ? '99+' : feed.unread}</span>}
      </button>
      {open && (
        <div className="ntf__panel" role="dialog" aria-label="Thông báo">
          <header className="ntf__head">
            <div>
              <strong>Thông báo</strong>
              <small className={feed.live ? 'is-live' : undefined}>{feed.live ? 'Đang cập nhật trực tiếp' : 'Đang kết nối lại…'}</small>
            </div>
            {feed.unread > 0 && (
              <button type="button" className="ntf__link" onClick={() => void feed.markRead().catch(() => undefined)}>Đánh dấu đã đọc</button>
            )}
          </header>
          {feed.items.length === 0 ? (
            <p className="ntf__empty">Chưa có thông báo. Lead mới tại showroom của bạn sẽ hiện ở đây ngay khi khách gửi yêu cầu.</p>
          ) : (
            <ul className="ntf__list">
              {feed.items.map((item) => (
                <li key={item.id} className={`ntf__item${item.read_at ? '' : ' is-unread'} ntf__item--${item.state}`}>
                  <div className="ntf__row">
                    <strong>{notificationTitle(item)}</strong>
                    <time dateTime={item.created_at}>{timeAgo(item.created_at)}</time>
                  </div>
                  <p>
                    {item.customer_name}
                    {item.vehicle_names.length > 0 && <> · {item.vehicle_names.join(', ')}</>}
                    <br /><small>{LEAD_SOURCE_LABELS[item.source ?? ''] ?? 'Yêu cầu tư vấn'}</small>
                  </p>
                  <div className="ntf__actions">
                    <Status item={item} isAdmin={isAdmin} />
                    {item.can_claim && (
                      <button type="button" className="ntf__claim" disabled={busy === item.id} onClick={(e) => { e.stopPropagation(); void claim(item); }}>
                        {busy === item.id ? 'Đang nhận…' : 'Nhận lead'}
                      </button>
                    )}
                    {(item.state === 'mine' || isAdmin) && (
                      <Link className="ntf__link" to={`/staff/leads/${item.lead_id}`} onClick={() => { read(item); setOpen(false); }}>Mở lead →</Link>
                    )}
                  </div>
                  {error?.id === item.id && <p className="ntf__error" role="alert">{error.text}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
