/**
 * Leads waiting for an owner, on the consultant's dashboard. The bell only
 * shows the latest notices, mixed with read and taken ones; this list keeps
 * every open offer in sight, longest-waiting first, with "Nhận lead" right on
 * the row. It refreshes on every pushed lead change (useStaffLive), so a lead a
 * colleague takes disappears and a new one appears without reloading.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAsyncRetry } from 'react-use';
import { claimLead, listLeadPool } from '../../api/notificationApi';
import { ApiError, apiErrorMessage } from '../../lib/api';
import { leadSourceT } from '../../lib/slots';
import { announceStaffChange, useStaffLive } from '../staff/useStaffLive';
import { Spinner } from '../ui/Spinner';
import { AiBadge } from '../staff/AiBadge';
import './LeadPool.css';

/** Waiting this long, the lead is also flagged to admins (staff_notifications.UNCLAIMED_AFTER). */
const LONG_WAIT_MIN = 30;

function waited(iso: string, now: number): { label: string; minutes: number } {
  const minutes = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return { label: 'Vừa đến', minutes };
  if (minutes < 60) return { label: `Chờ ${minutes} phút`, minutes };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { label: `Chờ ${hours} giờ ${minutes % 60 ? `${minutes % 60} phút` : ''}`.trim(), minutes };
  return { label: `Chờ ${Math.floor(hours / 24)} ngày`, minutes };
}

export function LeadPool() {
  const { t } = useTranslation();
  const pool = useAsyncRetry(() => listLeadPool(), []);
  useStaffLive(pool.retry);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; text: string } | null>(null);
  const [claimed, setClaimed] = useState<{ id: string; name: string } | null>(null);

  // Waiting times tick by the minute.
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  async function claim(leadId: string, name: string) {
    setBusy(leadId);
    setError(null);
    try {
      await claimLead(leadId);
      setClaimed({ id: leadId, name });
    } catch (err) {
      // 409: a colleague was faster; the refresh below removes the row.
      setError({ id: leadId, text: err instanceof ApiError && err.status === 409 ? err.detail : apiErrorMessage(err) });
    } finally {
      setBusy(null);
      pool.retry();
      announceStaffChange();
    }
  }

  const items = pool.value?.items ?? [];

  return (
    <section className="lpool" aria-labelledby="lpool-title">
      <header className="lpool__head">
        <div>
          <h2 id="lpool-title">
            Lead đang chờ nhận
            <span className={`lpool__count${items.length ? ' is-hot' : ''}`}>{items.length}</span>
          </h2>
          <p>Khách vừa gửi yêu cầu tới showroom của bạn. Ai nhận trước sẽ phụ trách và gọi cho khách.</p>
        </div>
      </header>

      {claimed && (
        <p className="lpool__done" role="status">
          Đã nhận lead của <strong>{claimed.name}</strong>.
          <Link to={`/staff/leads/${claimed.id}`}>Mở lead để gọi khách →</Link>
          <button type="button" aria-label="Đóng" onClick={() => setClaimed(null)}>×</button>
        </p>
      )}

      {pool.loading && !pool.value ? (
        <Spinner label="Đang tải lead chờ nhận…" />
      ) : pool.error ? (
        <p role="alert" className="consult__notice consult__notice--error">{apiErrorMessage(pool.error)}</p>
      ) : items.length === 0 ? (
        <p className="lpool__empty">Không có lead nào đang chờ. Lead mới sẽ hiện ở đây ngay khi khách gửi yêu cầu.</p>
      ) : (
        <ul className="lpool__list">
          {items.map((item) => {
            const wait = waited(item.lead_created_at ?? item.created_at, now);
            const long = wait.minutes >= LONG_WAIT_MIN;
            return (
              <li key={item.lead_id} className={`lpool__item${long ? ' is-long' : ''}`}>
                <div className="lpool__who">
                  <span className="ai-name"><strong>{item.customer_name}</strong><AiBadge source={item.source} /></span>
                  <span className="lpool__meta">
                    {[item.vehicle_names.join(', '), item.source ? leadSourceT(item.source, t) : t('source.contact'), item.area ?? item.showroom_name]
                      .filter(Boolean).join(' · ')}
                  </span>
                </div>
                <span className={`lpool__wait${long ? ' is-long' : ''}`}>
                  <i aria-hidden="true" />{wait.label}
                </span>
                <div className="lpool__act">
                  {item.can_claim ? (
                    <button type="button" className="lpool__claim" disabled={busy !== null} onClick={() => void claim(item.lead_id, item.customer_name)}>
                      {busy === item.lead_id ? 'Đang nhận…' : 'Nhận lead'}
                    </button>
                  ) : (
                    <Link className="lpool__link" to={`/staff/leads/${item.lead_id}`}>Phân công →</Link>
                  )}
                </div>
                {error?.id === item.lead_id && <p className="lpool__error" role="alert">{error.text}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
