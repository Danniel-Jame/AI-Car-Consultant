/**
 * Lead detail — full HITL workflow: customer, profile, conversation,
 * AI recommendation, review approve/adjust/reject, status, test drives.
 * Refresh-safe: PostgreSQL is the source of truth.
 */
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAsync, useAsyncRetry } from 'react-use';
import { getLeadContext, getReview, submitReview, updateLeadStatus } from '../../api/leadApi';
import { getVariant } from '../../api/catalogApi';
import { apiErrorMessage } from '../../lib/api';
import { chargingLabel, formatDistanceKm, formatPriceVnd, formatSeats, usageLabel } from '../../lib/format';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';
import type { ConsultantLeadContext, LeadStatus, VariantDetail } from '../../types/api';

/** Answers "what do I do next?" purely from persisted backend state. */
function NextSteps({ ctx }: { ctx: ConsultantLeadContext }) {
  const steps: string[] = [];
  const review = ctx.recommendation_review;
  if (!review || review.status === 'pending') steps.push('Duyệt đề xuất AI bên dưới (Phê duyệt / Điều chỉnh / Từ chối)');
  if (ctx.lead.status === 'new') steps.push('Liên hệ khách hàng, rồi cập nhật trạng thái lead');
  if (ctx.test_drive_requests.length === 0) steps.push('Hẹn lịch lái thử cho khách');
  if (steps.length === 0) steps.push('Lead đã hoàn tất vòng xử lý — theo dõi thêm nếu cần');
  return (
    <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 12, padding: '12px 16px' }} aria-label="Việc cần làm tiếp">
      <strong>Việc cần làm tiếp</strong>
      <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
        {steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {  return (
    <section style={{ background: '#fff', border: '1px solid #e2e8f2', borderRadius: 12, padding: 16 }}>
      <h3 style={{ margin: '0 0 12px' }}>{title}</h3>
      {children}
    </section>
  );
}

export function ConsultantLeadDetail() {
  const { leadId = '' } = useParams();
  const context = useAsyncRetry(() => getLeadContext(leadId), [leadId]);
  const [adjustIds, setAdjustIds] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (context.loading) return <Spinner label="Đang tải lead…" />;
  if (context.error || !context.value) {
    return (
      <EmptyState
        title="Không mở được lead"
        description={context.error ? apiErrorMessage(context.error) : undefined}
        action={<Link to="/consultant/leads"><Button variant="secondary">Về danh sách</Button></Link>}
      />
    );
  }

  const ctx = context.value;
  const review = ctx.recommendation_review;
  const reviewed = review && review.status !== 'pending';

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      context.retry();
    } catch (err) {
      setActionError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const onStatus = (status: LeadStatus) => run(() => updateLeadStatus(leadId, status));
  const onApprove = () => run(() => submitReview(leadId, { status: 'approved', consultant_note: note || undefined }));
  const onAdjust = () =>
    run(() =>
      submitReview(leadId, {
        status: 'adjusted',
        approved_variant_ids: adjustIds.split(',').map((s) => s.trim()).filter(Boolean),
        consultant_note: note || undefined,
      }),
    );
  const onReject = () => run(() => submitReview(leadId, { status: 'rejected', consultant_note: note || undefined }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Link to="/consultant/leads">← Danh sách leads</Link>
      <div>
        <h1 style={{ margin: 0 }}>{ctx.lead.name} <span className={`status-pill status-pill--${ctx.lead.status}`}>{ctx.lead.status}</span></h1>
        <p style={{ color: '#64748b' }}>{ctx.lead.phone} · {ctx.lead.lead_id}</p>
      </div>
      {actionError && <p role="alert" style={{ color: '#a12020' }}>{actionError}</p>}

      <NextSteps ctx={ctx} />

      <Section title="Hồ sơ khách hàng">
        <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 16px', margin: 0 }}>
          <dt>Ngân sách</dt><dd>{formatPriceVnd(ctx.profile.budget_max_vnd)}</dd>
          <dt>Số chỗ</dt><dd>{formatSeats(ctx.profile.seat_count)}</dd>
          <dt>Mục đích</dt><dd>{usageLabel(ctx.profile.usage ?? ctx.profile.usage_modes?.[0])}</dd>
          <dt>Quãng đường/ngày</dt><dd>{formatDistanceKm(ctx.profile.daily_distance_km)}</dd>
          <dt>Sạc</dt><dd>{chargingLabel(ctx.profile.charging_availability)}</dd>
        </dl>
      </Section>

      <Section title={`AI tư vấn · phiên ${ctx.session.session_id} (${ctx.session.agent_stage})`}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 320, overflowY: 'auto' }}>
          {ctx.conversation.length === 0 && <p>Chưa có hội thoại.</p>}
          {ctx.conversation.map((m, i) => (
            <div key={i} style={{ background: m.role === 'user' ? '#eef4ff' : '#f8fafc', borderRadius: 8, padding: '8px 12px' }}>
              <small style={{ color: '#64748b' }}>{m.role === 'user' ? 'Khách hàng' : 'AI'}</small>
              <p style={{ margin: '4px 0 0' }}>{m.content}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section title="AI đề xuất">
        {!review || review.ai_variant_ids.length === 0 ? (
          <p>Chưa có đề xuất AI cho lead này.</p>
        ) : (
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {review.ai_variant_ids.map((id) => (
              <li key={id}>
                <VariantName variantId={id} /> <small>({id})</small>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Duyệt đề xuất (HITL)">
        {review ? (
          <>
            <p>
              Trạng thái: <span className={`status-pill status-pill--${review.status}`}>{review.status}</span>
              {review.reviewed_at && <small> · duyệt lúc {new Date(review.reviewed_at).toLocaleString('vi-VN')}</small>}
            </p>
            {review.approved_variant_ids.length > 0 && <p>Đã duyệt: {review.approved_variant_ids.join(', ')}</p>}
            {review.consultant_note && <p>Ghi chú: {review.consultant_note}</p>}
            {!reviewed && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontWeight: 600 }}>
                  Ghi chú tư vấn
                  <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nhận xét cho khách hàng…" style={{ padding: 10, borderRadius: 8, border: '1px solid #cbd5e1' }} />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontWeight: 600 }}>
                  Phiên bản điều chỉnh (cách nhau dấu phẩy, chỉ khi chọn Điều chỉnh)
                  <input value={adjustIds} onChange={(e) => setAdjustIds(e.target.value)} placeholder="vf6_plus, vf8_eco" style={{ padding: 10, borderRadius: 8, border: '1px solid #cbd5e1' }} />
                </label>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Button variant="primary" disabled={busy} onClick={onApprove}>Phê duyệt AI</Button>
                  <Button variant="secondary" disabled={busy} onClick={onAdjust}>Điều chỉnh</Button>
                  <Button variant="secondary" disabled={busy} onClick={onReject}>Từ chối</Button>
                </div>
              </div>
            )}
          </>
        ) : (
          <p>Chưa có bản duyệt.</p>
        )}
        <ReviewLoader leadId={leadId} />
      </Section>

      <Section title="Trạng thái lead">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {(['new', 'contacted', 'scheduled'] as LeadStatus[]).map((s) => (
            <Button key={s} variant={ctx.lead.status === s ? 'primary' : 'secondary'} disabled={busy} onClick={() => onStatus(s)}>
              {s}
            </Button>
          ))}
        </div>
      </Section>

      <Section title="Lái thử">
        {ctx.test_drive_requests.length === 0 ? (
          <p>Chưa có yêu cầu lái thử.</p>
        ) : (
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {ctx.test_drive_requests.map((t) => (
              <li key={t.id}>{t.variant_id} · {t.requested_date} · <small>{t.id}</small></li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function VariantName({ variantId }: { variantId: string }) {
  const v = useAsync(() => getVariant(variantId), [variantId]);
  const detail: VariantDetail | undefined = v.value ?? undefined;
  if (v.loading) return <span>…</span>;
  if (!detail) return <span>{variantId}</span>;
  return (
    <span>
      {detail.name} — {formatPriceVnd(detail.price_vnd)}, {formatSeats(detail.seat_count)}, {formatDistanceKm(detail.range_km)}
    </span>
  );
}

function ReviewLoader({ leadId }: { leadId: string }) {
  const r = useAsync(() => getReview(leadId).catch(() => null), [leadId]);
  if (r.loading || !r.value) return null;
  return (
    <p style={{ color: '#64748b', fontSize: 13 }}>
      Review: {r.value.status} · duyệt {r.value.approved_variant_ids.join(', ') || '—'}
    </p>
  );
}
