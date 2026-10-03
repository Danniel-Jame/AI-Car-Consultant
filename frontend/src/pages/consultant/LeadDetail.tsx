/**
 * Lead detail — full HITL workflow: customer, profile, conversation,
 * AI recommendation, review approve/adjust/reject, status, test drives.
 * Refresh-safe: PostgreSQL is the source of truth.
 */
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAsync, useAsyncRetry } from 'react-use';
import {
  getLeadContext,
  getLeadHistory,
  getReview,
  scheduleTestDrive,
  submitReview,
  updateLeadStatus,
  updateTestDriveStatus,
} from '../../api/leadApi';
import { getVariant } from '../../api/catalogApi';
import { apiErrorMessage } from '../../lib/api';
import { chargingLabelT, formatDistanceKm, formatPriceVnd, formatSeats, usageLabelT } from '../../lib/format';
import { driveStatusVi, leadStatusVi, reviewStatusVi } from '../../lib/consultantLabels';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';
import type { ConsultantLeadContext, LeadStatus, TestDriveStatus, VariantDetail } from '../../types/api';

/** Answers "what do I do next?" purely from persisted backend state. */
function NextSteps({ ctx }: { ctx: ConsultantLeadContext }) {
  const { t } = useTranslation();
  const steps: string[] = [];
  const review = ctx.recommendation_review;
  if (!review || review.status === 'pending') steps.push(t('crm.dNextReview'));
  if (ctx.lead.status === 'new') steps.push(t('crm.dNextContact'));
  if (ctx.test_drive_requests.length === 0) steps.push(t('crm.dNextDrive'));
  if (ctx.lead.status === 'qualified') steps.push(t('crm.dNextConvert', { defaultValue: 'Chỉ đánh dấu Đã chuyển đổi khi chốt bán hàng.' }));
  if (steps.length === 0) steps.push(t('crm.dNextDone'));
  return (
    <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 12, padding: '12px 16px' }} aria-label={t('crm.dNextTitle')}>
      <strong>{t('crm.dNextTitle')}</strong>
      <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
        {steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {  return (
    <section className="consult__panel">
      <h3 style={{ margin: '0 0 12px' }}>{title}</h3>
      {children}
    </section>
  );
}

export function ConsultantLeadDetail() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith('en') ? 'en-US' : 'vi-VN';
  const { leadId = '' } = useParams();
  const context = useAsyncRetry(() => getLeadContext(leadId), [leadId]);
  const [adjustIds, setAdjustIds] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (context.loading) return <Spinner label={t('crm.dLoading')} />;
  if (context.error || !context.value) {
    return (
      <EmptyState
        title={t('crm.dFail')}
        description={context.error ? apiErrorMessage(context.error) : undefined}
        action={<Link to="/consultant/leads"><Button variant="secondary">{t('crm.dBackList')}</Button></Link>}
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
  const onAdjust = () => {
    const ids = adjustIds.split(',').map((s) => s.trim()).filter(Boolean);
    if (ids.length === 0) {
      setActionError(t('crm.dAdjustRequired', { defaultValue: 'Điều chỉnh cần chọn ít nhất một phiên bản thay thế.' }));
      return Promise.resolve();
    }
    if (!note.trim()) {
      setActionError(t('crm.dAdjustNoteRequired', { defaultValue: 'Điều chỉnh cần ghi rõ lý do thay đổi.' }));
      return Promise.resolve();
    }
    return run(() =>
      submitReview(leadId, {
        status: 'adjusted',
        approved_variant_ids: ids,
        consultant_note: note || undefined,
      }),
    );
  };
  const onReject = () => {
    if (!note.trim()) {
      setActionError(t('crm.dRejectRequired', { defaultValue: 'Từ chối cần ghi rõ lý do cho khách hàng.' }));
      return Promise.resolve();
    }
    return run(() => submitReview(leadId, { status: 'rejected', consultant_note: note || undefined }));
  };

  return (
    <div className="consult__page consult__lead-detail">
      <Link to="/consultant/leads">{t('crm.dBackLeads')}</Link>
      <div>
                  <h1 style={{ margin: 0 }}>{ctx.lead.name} <span className={`status-pill status-pill--${ctx.lead.status}`}>{leadStatusVi(ctx.lead.status)}</span></h1>
        <p style={{ color: 'var(--text-muted)' }}>{ctx.lead.phone} · {ctx.lead.lead_id}</p>
      </div>
      {actionError && <p role="alert" style={{ color: '#a12020' }}>{actionError}</p>}

      <NextSteps ctx={ctx} />

      <Section title={t('crm.dCustomer', { defaultValue: 'Khách hàng' })}>
        <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 16px', margin: 0 }}>
          <dt>{t('lead.name')}</dt><dd>{ctx.lead.name}</dd>
          <dt>{t('lead.phone')}</dt><dd>{ctx.lead.phone}</dd>
          {ctx.lead.email && (<><dt>Email</dt><dd>{ctx.lead.email}</dd></>)}
          {ctx.lead.preferred_contact_time && (
            <><dt>{t('lead.contactTime', { defaultValue: 'Thời gian liên hệ mong muốn' })}</dt>
            <dd>{ctx.lead.preferred_contact_time}</dd></>)}
        </dl>
      </Section>

      <Section title={t('crm.dProfile')}>
        <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 16px', margin: 0 }}>
          <dt>{t('crm.dBudget')}</dt><dd>{formatPriceVnd(ctx.profile.budget_max_vnd)}</dd>
          <dt>{t('crm.dSeats')}</dt><dd>{formatSeats(ctx.profile.seat_count)}</dd>
          <dt>{t('crm.dPurpose')}</dt><dd>{usageLabelT(ctx.profile.usage ?? ctx.profile.usage_modes?.[0], t)}</dd>
          <dt>{t('crm.dDaily')}</dt><dd>{formatDistanceKm(ctx.profile.daily_distance_km)}</dd>
          <dt>{t('crm.dCharging')}</dt><dd>{chargingLabelT(ctx.profile.charging_availability, t)}</dd>
        </dl>
      </Section>

      <Section title={t('crm.dSession', { s: ctx.session.session_id, st: ctx.session.agent_stage })}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 320, overflowY: 'auto' }}>
          {ctx.conversation.length === 0 && <p>{t('crm.dNoConv')}</p>}
          {ctx.conversation.map((m, i) => (
            <div key={i} style={{ background: m.role === 'user' ? '#eef4ff' : '#f8fafc', borderRadius: 8, padding: '8px 12px' }}>
              <small style={{ color: 'var(--text-muted)' }}>{m.role === 'user' ? t('crm.dCustomer') : 'AI'}</small>
              <p style={{ margin: '4px 0 0' }}>{m.content}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section title={t('crm.dSuggest')}>
        {!review || review.ai_variant_ids.length === 0 ? (
          <p>{t('crm.dNoSuggest')}</p>
        ) : (
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {review.ai_variant_ids.map((id) => (
              <li key={id}>
                <VariantName variantId={id} /> <small>({id})</small>
                <AiRationale review={review} variantId={id} />
              </li>
            ))}
          </ul>
        )}
        {ctx.session.recommended_variant_ids.length > 0 && (
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            {t('crm.dSessionRecs', { defaultValue: 'Phiên AI đã đề xuất: {{v}}', v: ctx.session.recommended_variant_ids.join(', ') })}
          </p>
        )}
      </Section>

      <Section title={t('crm.dReview')}>
        {review ? (
          <>
            <p>
              {t('crm.status')}: <span className={`status-pill status-pill--${review.status}`}>{reviewStatusVi(review.status)}</span>
              {review.reviewed_at && <small>{t('crm.dReviewedAt', { v: new Date(review.reviewed_at).toLocaleString(locale) })}</small>}
            </p>
            {review.approved_variant_ids.length > 0 && <p>{t('crm.dApproved')} {review.approved_variant_ids.join(', ')}</p>}
            {review.consultant_note && <p>{t('crm.dNote')} {review.consultant_note}</p>}
            {!reviewed && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontWeight: 600 }}>
                  {t('crm.dNoteLabel')}
                  <input value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} placeholder={t('crm.dNotePh')} style={{ padding: 10, borderRadius: 8, border: '1px solid #cbd5e1' }} />
                  <small style={{ fontWeight: 400, color: 'var(--text-muted)' }}>
                    {t('crm.dNoteHint', { defaultValue: 'Ghi chú tư vấn viên — không phải thông tin catalog chính thức.' })}
                  </small>
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontWeight: 600 }}>
                  {t('crm.dAdjustLabel')}
                  <input value={adjustIds} maxLength={200} onChange={(e) => setAdjustIds(e.target.value)} placeholder="vf6_plus, vf8_eco" style={{ padding: 10, borderRadius: 8, border: '1px solid #cbd5e1' }} />
                </label>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Button variant="primary" disabled={busy} onClick={onApprove}>{t('crm.dApprove')}</Button>
                  <Button variant="secondary" disabled={busy} onClick={onAdjust}>{t('crm.dAdjust')}</Button>
                  <Button variant="secondary" disabled={busy} onClick={onReject}>{t('crm.dReject')}</Button>
                </div>
              </div>
            )}
          </>
        ) : (
          <p>{t('crm.dNoReview')}</p>
        )}
        <ReviewLoader leadId={leadId} />
      </Section>

      <Section title={t('crm.dStatus')}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} role="group" aria-label={t('crm.dStatus')}>
          {(['new', 'contacted', 'qualified', 'converted', 'lost'] as LeadStatus[]).map((s) => (
            <Button key={s} variant={ctx.lead.status === s ? 'primary' : 'secondary'} disabled={busy} onClick={() => onStatus(s)}>
              {leadStatusVi(s)}
            </Button>
          ))}
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: 13, margin: '8px 0 0' }}>
          {t('crm.dLifecycle', {
            defaultValue: 'Tạo: {{c}} · Cập nhật: {{u}} · Đặt lịch lái thử không tự động chuyển đổi thành bán hàng.',
            c: new Date(ctx.lead.created_at).toLocaleString(locale),
            u: new Date(ctx.lead.updated_at).toLocaleString(locale),
          })}
        </p>
        <LeadHistory leadId={leadId} />
      </Section>

      {(ctx.session.compare_variant_ids?.length || ctx.session.tco_context) && (
        <Section title={t('crm.dContext', { defaultValue: 'Ngữ cảnh so sánh / TCO' })}>
          {ctx.session.compare_variant_ids && ctx.session.compare_variant_ids.length > 0 && (
            <p style={{ margin: '0 0 8px' }}>
              {t('crm.dCompareCtx', { defaultValue: 'Đã so sánh: {{v}}', v: ctx.session.compare_variant_ids.join(', ') })}
            </p>
          )}
          {ctx.session.tco_context && (
            <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 13 }}>
              {JSON.stringify(ctx.session.tco_context, null, 2)}
            </pre>
          )}
        </Section>
      )}

      <Section title={t('crm.dDrives')}>
        {ctx.test_drive_requests.length === 0 ? (
          <p>{t('crm.dNoDrives')}</p>
        ) : (
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {ctx.test_drive_requests.map((d) => (
              <li key={d.id}>
                {d.variant_id} · {d.requested_date} · <span className={`status-pill status-pill--${d.status ?? 'requested'}`}>{driveStatusVi(d.status ?? 'requested')}</span>
                {' '}
                <DriveActions
                  driveId={d.id}
                  status={(d.status ?? 'requested') as TestDriveStatus}
                  busy={busy}
                  onDone={() => context.retry()}
                  onError={setActionError}
                />
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

/** Grounded AI rationale: only what the backend review snapshot contains. */
function AiRationale({ review, variantId }: { review: { ai_recommendations: Record<string, unknown>[] }; variantId: string }) {
  const entry = review.ai_recommendations.find((r) => {
    const v = (r as { variant_id?: unknown }).variant_id;
    return v === variantId;
  }) as { match_reasons?: unknown; trade_offs?: unknown } | undefined;
  const reasons = Array.isArray(entry?.match_reasons) ? (entry.match_reasons as unknown[]).map(String) : [];
  if (reasons.length === 0) return null;
  return <p style={{ margin: '4px 0 0', fontSize: 13, color: '#334155' }}>✓ {reasons.join(' · ')}</p>;
}

function VariantName({ variantId }: { variantId: string }) {  const v = useAsync(() => getVariant(variantId), [variantId]);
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
    <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>
      Review: {r.value.status} · {r.value.approved_variant_ids.join(', ') || '—'}
    </p>
  );
}

function LeadHistory({ leadId }: { leadId: string }) {
  const h = useAsync(() => getLeadHistory(leadId).catch(() => []), [leadId]);
  if (h.loading || !h.value || h.value.length === 0) return null;
  return (
    <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 13, color: '#475569' }}>
      {h.value.map((item, i) => (
        <li key={i}>
          {item.from_status ?? '—'} → {item.to_status} · {new Date(item.created_at).toLocaleString()}
        </li>
      ))}
    </ul>
  );
}

function DriveActions({ driveId, status, busy, onDone, onError }: {
  driveId: string;
  status: TestDriveStatus;
  busy: boolean;
  onDone: () => void;
  onError: (msg: string | null) => void;
}) {
  const { t } = useTranslation();
  async function run(fn: () => Promise<unknown>) {
    onError(null);
    try {
      await fn();
      onDone();
    } catch (err) {
      onError(apiErrorMessage(err));
    }
  }
  return (
    <span style={{ display: 'inline-flex', gap: 6 }}>
      {status === 'requested' && (
        <Button variant="secondary" disabled={busy} onClick={() => run(() => scheduleTestDrive(driveId))}>
          {t('crm.dSchedule', { defaultValue: 'Xếp lịch' })}
        </Button>
      )}
      {status === 'scheduled' && (
        <>
          <Button variant="secondary" disabled={busy} onClick={() => run(() => updateTestDriveStatus(driveId, 'completed'))}>
            {t('crm.dComplete', { defaultValue: 'Hoàn thành' })}
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => run(() => updateTestDriveStatus(driveId, 'cancelled'))}>
            {t('crm.dCancel', { defaultValue: 'Hủy' })}
          </Button>
        </>
      )}
    </span>
  );
}
