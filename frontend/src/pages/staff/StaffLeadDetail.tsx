/**
 * Lead dossier for staff. One screen answers: who is this, what do they
 * need, what did the AI suggest, what happens next. The consultant works the
 * lead through the consultation stages (LeadOutcome); admins can do the same
 * on any lead and reassign it within the showroom's team.
 *
 * Decisions use fixed choices (status stepper, note presets, variant
 * dropdowns) so records stay comparable across consultants.
 */
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAsync, useAsyncRetry } from 'react-use';
import { getLeadContext, scheduleTestDrive, submitReview, updateLeadStatus, updateTestDriveStatus, type LeadOutcome as Outcome } from '../../api/leadApi';
import { assignAdminLead, fetchAdminConsultants, fetchAdminLeadContext, rerouteAdminLead, updateAdminLeadStatus } from '../../api/adminApi';
import { listVehicles } from '../../api/catalogApi';
import { apiErrorMessage } from '../../lib/api';
import { chargingLabelT, formatDistanceKm, formatPriceVnd, toUILang, usageLabelT } from '../../lib/format';
import { classificationT, driveStatusT, leadStatusT, reviewStatusT } from '../../lib/consultantLabels';
import { leadStage } from '../../lib/consultantTheme';
import { cityLabelT, leadSourceT, timeSlotLabelT } from '../../lib/slots';
import { useAuthStore } from '../../store/authStore';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';
import type { LeadStage, ReviewStatus, TestDriveStatus } from '../../types/api';
import { LeadClose, LeadOutcome } from '../../components/staff/LeadOutcome';
import { AiBadge } from '../../components/staff/AiBadge';
import './staffPages.css';
import { useStaffLive } from '../../components/staff/useStaffLive';

const NOTE_PRESETS: Record<Exclude<ReviewStatus, 'pending'>, string[]> = {
  approved: [
    'Đề xuất phù hợp ngân sách và nhu cầu của khách',
    'Khách xác nhận quan tâm mẫu xe được đề xuất',
    'Phù hợp số chỗ ngồi và quãng đường hằng ngày',
  ],
  adjusted: [
    'Khách cần thêm chỗ ngồi',
    'Khách ưu tiên tầm hoạt động dài hơn',
    'Ngân sách của khách đã thay đổi',
    'Khách muốn phiên bản trang bị cao hơn',
    'Khách muốn cân nhắc phân khúc khác',
  ],
  rejected: [
    'Khách chưa có kế hoạch mua trong 3 tháng tới',
    'Ngân sách không phù hợp các mẫu hiện có',
    'Khách đã chọn thương hiệu khác',
    'Thông tin liên hệ không chính xác',
  ],
};
const OTHER = '__other__';

function Panel({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="consult__panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
        <h3>{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function StaffLeadDetail() {
  const { t, i18n } = useTranslation();
  const lang = toUILang(i18n.language);
  const locale = lang === 'en' ? 'en-US' : 'vi-VN';
  const fmtDateTime = (iso: string) => new Date(iso).toLocaleString(locale, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const fmtDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(locale, { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
  const { leadId = '' } = useParams();
  const isAdmin = useAuthStore((s) => s.user?.role === 'admin');
  const context = useAsyncRetry(() => (isAdmin ? fetchAdminLeadContext(leadId) : getLeadContext(leadId)), [leadId, isAdmin]);
  const catalog = useAsync(() => listVehicles({ page_size: 100, include_inactive: true }), []);
  useStaffLive(() => context.retry());
  const consultants = useAsync(() => (isAdmin ? fetchAdminConsultants() : Promise.resolve([])), [isAdmin]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [decision, setDecision] = useState<Exclude<ReviewStatus, 'pending'>>('approved');
  const [preset, setPreset] = useState('');
  const [otherNote, setOtherNote] = useState('');
  const [picks, setPicks] = useState<string[]>(['', '', '']);
  const [convoOpen, setConvoOpen] = useState(false);

  const variants = useMemo(() => {
    const map = new Map<string, { label: string; price: number | null; vehicle: string }>();
    for (const v of catalog.value?.items ?? []) {
      for (const x of v.variants) map.set(x.id, { label: x.name.startsWith(v.name) ? x.name : `${v.name} ${x.name}`, price: x.price_vnd ?? null, vehicle: v.name });
    }
    return map;
  }, [catalog.value]);
  const variantGroups = useMemo(() => (catalog.value?.items ?? []).filter((v) => v.variants.length > 0), [catalog.value]);
  const variantName = (id: string) => variants.get(id)?.label ?? id;

  if (context.loading && !context.value) return <Spinner label={t('crm.dLoading')} />;
  if (context.error || !context.value) {
    return (
      <EmptyState
        title={t('crm.dFail')}
        description={context.error ? apiErrorMessage(context.error) : undefined}
        action={<Link to="/staff/leads"><Button variant="secondary">{t('crm.dBackList')}</Button></Link>}
      />
    );
  }

  const ctx = context.value;
  const lead = ctx.lead;
  const stage = leadStage(lead.status);
  const review = ctx.recommendation_review;
  // Consultants act on their own leads (the API only returns those); admins act on any lead.
  // A closed lead (Hoàn tất / Không liên hệ được) is read-only for everyone.
  const closed = stage === 'completed' || stage === 'lost';
  const canAct = !closed;
  const canReview = !isAdmin && !closed;
  const team = (consultants.value ?? []).filter((c) => c.active && (ctx.showroom ? c.showroom_id === ctx.showroom.id : true));
  const moveLead = (status: LeadStage, outcome: Outcome, ok: string) => void run(
    () => (isAdmin ? updateAdminLeadStatus(leadId, status, outcome) : updateLeadStatus(leadId, status, outcome)), ok);
  const profile = ctx.profile ?? {};
  const contact = ctx.customer;

  async function run(fn: () => Promise<unknown>, ok?: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
      context.retry();
      if (ok) setNotice(ok);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function submitDecision() {
    const note = preset === OTHER ? otherNote.trim() : preset;
    const chosen = picks.filter(Boolean);
    if ((decision === 'adjusted' || decision === 'rejected') && !note) {
      setError(decision === 'rejected' ? 'Chọn lý do từ chối.' : 'Chọn lý do điều chỉnh.');
      return;
    }
    if (decision === 'adjusted' && chosen.length === 0) {
      setError('Chọn ít nhất một phiên bản thay thế.');
      return;
    }
    if (new Set(chosen).size !== chosen.length) {
      setError('Mỗi phiên bản chỉ chọn một lần.');
      return;
    }
    void run(() => submitReview(leadId, {
      status: decision,
      approved_variant_ids: decision === 'adjusted' ? chosen : undefined,
      consultant_note: note || undefined,
    }), 'Đã lưu kết quả duyệt đề xuất.');
  }

  const needs = [
    profile.budget_max_vnd ? { label: 'Ngân sách tối đa', value: formatPriceVnd(profile.budget_max_vnd, lang) } : null,
    profile.seat_count ? { label: t('crm.dSeats'), value: `${profile.seat_count} chỗ` } : null,
    profile.usage || profile.usage_modes?.length ? { label: t('crm.dPurpose'), value: usageLabelT(profile.usage ?? profile.usage_modes?.[0], t) } : null,
    profile.daily_distance_km ? { label: t('crm.dDaily'), value: formatDistanceKm(profile.daily_distance_km, lang) } : null,
    profile.charging_availability ? { label: 'Điều kiện sạc', value: chargingLabelT(profile.charging_availability, t) } : null,
  ].filter((x): x is { label: string; value: string } => Boolean(x));

  const recIds = review?.ai_variant_ids?.length ? review.ai_variant_ids : ctx.session.recommended_variant_ids ?? [];
  const reasonsFor = (id: string) => {
    const entry = review?.ai_recommendations.find((r) => (r as { variant_id?: string }).variant_id === id) as { match_reasons?: unknown } | undefined;
    return Array.isArray(entry?.match_reasons) ? (entry!.match_reasons as unknown[]).map(String) : [];
  };
  return (
    <div className="consult__page">
      <Link to="/staff/leads" className="st-back">{t('crm.dBackLeads')}</Link>

      <div className="st-hero">
        <div>
          <h2 className="ai-name">{lead.name}<AiBadge source={lead.source} size="md" /></h2>
          <p>
            {lead.source ? leadSourceT(lead.source, t) : t('source.contact')} · tạo {fmtDateTime(lead.created_at)}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className={`status-pill status-pill--${stage}`}>{leadStatusT(lead.status, t)}</span>
          {lead.classification && <span className={`class-pill class-pill--${lead.classification}`}>{classificationT(lead.classification, t)}</span>}
          {ctx.showroom && <span className="st-chip">{ctx.showroom.name}</span>}
          <a className="v-btn v-btn--light" href={`tel:${lead.phone}`} style={{ minHeight: 40 }}>Gọi {lead.phone}</a>
        </div>
      </div>

      {error && <p role="alert" className="consult__notice consult__notice--error">{error}</p>}
      {notice && <p role="status" className="consult__notice consult__notice--ok">{notice}</p>}
      {closed && (
        <p className="st-locked" role="note">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
          Lead đã đóng: chỉ xem, không chỉnh sửa hay thao tác thêm.
        </p>
      )}

      <div className="st-detail">
        <div className="st-detail__main">
          <LeadOutcome
            key={`${lead.status}-${lead.updated_at}`}
            lead={lead}
            canAct={canAct}
            busy={busy}
            onMove={moveLead}
          />

          <Panel title="Nhu cầu khách hàng">
            {needs.length > 0 ? (
              <div className="st-needs">
                {needs.map((n) => <div key={n.label} className="st-need"><small>{n.label}</small><strong>{n.value}</strong></div>)}
              </div>
            ) : (
              <p className="consult__muted">Chưa có thông tin nhu cầu.</p>
            )}
            <dl className="st-kv st-kv--wide" style={{ marginTop: needs.length > 0 ? 16 : 0 }}>
              {lead.interested_vehicle_ids.length > 0 && (
                <><dt>Xe quan tâm</dt><dd>{lead.interested_vehicle_ids.map((id) => catalog.value?.items.find((v) => v.id === id)?.name ?? id).join(', ')}</dd></>
              )}
              {typeof ctx.handoff_context?.customer_variant_id === 'string' && (
                <><dt>Phiên bản</dt><dd>{variantName(ctx.handoff_context.customer_variant_id)}</dd></>
              )}
              {typeof ctx.handoff_context?.customer_note === 'string' && (
                <><dt>Khách ghi chú</dt><dd>“{ctx.handoff_context.customer_note}”</dd></>
              )}
              {(ctx.session.compare_variant_ids?.length ?? 0) > 1 && (
                <><dt>Đã so sánh</dt><dd>{ctx.session.compare_variant_ids!.map(variantName).join(' · ')}</dd></>
              )}
            </dl>
          </Panel>

          <Panel title="Đề xuất của AI" aside={review && recIds.length > 0 ? <span className={`status-pill status-pill--${review.status}`}>{reviewStatusT(review.status, t)}</span> : undefined}>
            {recIds.length === 0 ? (
              <p className="consult__muted">{t('crm.dNoSuggest')}</p>
            ) : (
              <ul className="st-recs">
                {recIds.map((id) => (
                  <li key={id} className="st-rec">
                    <strong>{variantName(id)}</strong>
                    {variants.get(id)?.price ? <span>{formatPriceVnd(variants.get(id)!.price, lang)}</span> : null}
                    {reasonsFor(id).length > 0 && <em>✓ {reasonsFor(id).join(' · ')}</em>}
                  </li>
                ))}
              </ul>
            )}
            {review && review.status !== 'pending' && (
              <div className="st-review">
                {review.approved_variant_ids.length > 0 && <p style={{ margin: 0 }}><strong>Phiên bản đã tư vấn:</strong> {review.approved_variant_ids.map(variantName).join(', ')}</p>}
                {review.consultant_note && <p style={{ margin: 0 }}><strong>{t('crm.dNote')}</strong> {review.consultant_note}</p>}
                {review.reviewed_at && <small>{t('crm.dReviewedAt', { v: fmtDateTime(review.reviewed_at) })}</small>}
              </div>
            )}
            {review && review.status === 'pending' && recIds.length > 0 && canReview && (
              <div className="st-review">
                <div className="st-decision" role="group" aria-label="Quyết định">
                  {(['approved', 'adjusted', 'rejected'] as const).map((d) => (
                    <button key={d} type="button" aria-pressed={decision === d} onClick={() => { setDecision(d); setPreset(''); }}>
                      {d === 'approved' ? 'Giữ đề xuất' : d === 'adjusted' ? t('crm.dAdjust') : t('crm.dReject')}
                    </button>
                  ))}
                </div>
                {decision === 'adjusted' && (
                  <div style={{ display: 'grid', gap: 8 }}>
                    <span style={{ fontWeight: 650, fontSize: 13.5 }}>Phiên bản thay thế (tối đa 3)</span>
                    {picks.map((value, i) => (
                      <select key={i} value={value} aria-label={`Phiên bản ${i + 1}`} onChange={(e) => setPicks((prev) => prev.map((p, j) => (j === i ? e.target.value : p)))}>
                        <option value="">{i === 0 ? '— Chọn phiên bản —' : '— Không chọn —'}</option>
                        {variantGroups.map((v) => (
                          <optgroup key={v.id} label={v.name}>
                            {v.variants.map((x) => <option key={x.id} value={x.id}>{x.name}{x.price_vnd ? ` · ${formatPriceVnd(x.price_vnd, lang)}` : ''}</option>)}
                          </optgroup>
                        ))}
                      </select>
                    ))}
                  </div>
                )}
                <label>
                  {decision === 'approved' ? 'Ghi chú tư vấn (không bắt buộc)' : decision === 'adjusted' ? 'Lý do điều chỉnh' : 'Lý do từ chối'}
                  <select value={preset} onChange={(e) => setPreset(e.target.value)}>
                    <option value="">— Chọn ghi chú —</option>
                    {NOTE_PRESETS[decision].map((n) => <option key={n} value={n}>{n}</option>)}
                    <option value={OTHER}>Khác (ghi rõ)…</option>
                  </select>
                </label>
                {preset === OTHER && (
                  <label>
                    Nội dung
                    <textarea value={otherNote} maxLength={500} onChange={(e) => setOtherNote(e.target.value)} placeholder="Ghi chú ngắn cho hồ sơ" />
                  </label>
                )}
                <div><Button variant="primary" disabled={busy} onClick={submitDecision}>Lưu quyết định</Button></div>
              </div>
            )}
          </Panel>

          <Panel title={t('staff.testDrives')}>
            {ctx.test_drive_requests.length === 0 ? (
              <p className="consult__muted">Chưa có lịch lái thử.</p>
            ) : (
              <div className="st-drives">
                {ctx.test_drive_requests.map((d) => {
                  const status = (d.status ?? 'requested') as TestDriveStatus;
                  return (
                    <div key={d.id} className="st-drive">
                      <div className="st-drive__info">
                        <strong>{d.variant_name ?? variantName(d.variant_id)}</strong>
                        <span>{fmtDate(d.requested_date)}{d.preferences?.preferred_time ? ` · ${timeSlotLabelT(d.preferences.preferred_time, t, lang)}` : ''}</span>
                        <span>{d.showroom_name ?? d.preferences?.preferred_location ?? 'Chưa chọn showroom'}</span>
                        {d.preferences?.note && <span>“{d.preferences.note}”</span>}
                      </div>
                      <div className="st-drive__actions">
                        <span className={`status-pill status-pill--drive status-pill--${status}`}>{driveStatusT(status, t)}</span>
                        {canReview && status === 'requested' && <Button size="sm" variant="primary" disabled={busy} onClick={() => void run(() => scheduleTestDrive(d.id), 'Đã xác nhận lịch lái thử.')}>Xác nhận lịch</Button>}
                        {canReview && status === 'scheduled' && <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(() => updateTestDriveStatus(d.id, 'completed'), 'Đã ghi nhận hoàn thành.')}>Hoàn thành</Button>}
                        {canReview && (status === 'requested' || status === 'scheduled') && <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(() => updateTestDriveStatus(d.id, 'cancelled'), 'Đã hủy lịch.')}>Hủy</Button>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>

          <section className="consult__panel">
            <button type="button" className="st-collapse" aria-expanded={convoOpen} onClick={() => setConvoOpen((v) => !v)}>
              <span>Hội thoại với trợ lý AI</span>
              <span>{convoOpen ? 'Thu gọn' : `Xem ${ctx.conversation.length} tin nhắn`}</span>
            </button>
            {convoOpen && (
              <div className="st-convo" style={{ marginTop: 14 }}>
                {ctx.conversation.length === 0 && <p className="consult__muted">Không có hội thoại.</p>}
                {ctx.conversation.map((m, i) => (
                  <div key={i} className={`st-bubble st-bubble--${m.role === 'user' ? 'user' : 'assistant'}`}>{m.content}</div>
                ))}
              </div>
            )}
          </section>

          {/* Closing is the last step, after the drives above are settled. */}
          <LeadClose lead={lead} drives={ctx.test_drive_requests} canAct={canAct} busy={busy} onMove={moveLead} />
        </div>

        <aside className="st-detail__side">
          <Panel title="Liên hệ">
            <dl className="st-kv">
              <dt>Họ tên</dt><dd>{contact?.full_name ?? lead.name}</dd>
              <dt>Điện thoại</dt><dd className="st-kv__line"><a href={`tel:${lead.phone}`}>{lead.phone}</a></dd>
              {(lead.email ?? contact?.email) && <><dt>Email</dt><dd className="st-kv__line" title={lead.email ?? contact?.email ?? undefined}><a href={`mailto:${lead.email ?? contact?.email}`}>{lead.email ?? contact?.email}</a></dd></>}
              {lead.preferred_contact_time && <><dt>Giờ gọi</dt><dd>{timeSlotLabelT(lead.preferred_contact_time, t, lang)}</dd></>}
            </dl>
          </Panel>

          <Panel title="Khu vực mong muốn">
            <div className="st-place">
              {ctx.showroom ? (
                <>
                  <span className="st-place__label">Showroom</span>
                  <strong>{ctx.showroom.name}</strong>
                  <small>{ctx.showroom.address}</small>
                </>
              ) : (
                <>
                  <span className="st-place__label">Khu vực</span>
                  <strong>{contact?.city ? cityLabelT(contact.city, t) : 'Chưa chọn'}</strong>
                </>
              )}
            </div>
            <dl className="st-kv" style={{ marginTop: 14 }}>
              <dt>Phụ trách</dt><dd>{ctx.consultant?.name ?? 'Chưa có người nhận'}</dd>
            </dl>
            {isAdmin && !closed && (
              <div style={{ display: 'grid', gap: 8, marginTop: 14 }}>
                <select
                  className="consult__select"
                  value={ctx.consultant?.id ?? ''}
                  disabled={busy}
                  aria-label="Phân công tư vấn viên"
                  onChange={(e) => void run(() => assignAdminLead(leadId, e.target.value || null), 'Đã phân công lại.')}
                >
                  <option value="">— Chưa có người nhận —</option>
                  {team.map((c) => <option key={c.id} value={c.id}>{c.full_name ?? c.username}</option>)}
                  {ctx.consultant && !team.some((c) => c.id === ctx.consultant?.id) && <option value={ctx.consultant.id}>{ctx.consultant.name}</option>}
                </select>
                <Button variant="secondary" disabled={busy} onClick={() => void run(() => rerouteAdminLead(leadId), 'Đã chạy lại định tuyến tự động.')}>Định tuyến tự động</Button>
              </div>
            )}
          </Panel>

          <Panel title="Dòng thời gian">
            {(ctx.history ?? []).length === 0 ? (
              <p className="consult__muted">Chưa có thay đổi.</p>
            ) : (
              <ol className="st-timeline">
                {[...(ctx.history ?? [])].reverse().map((h, i) => (
                  <li key={i}>
                    {h.from_status && h.from_status !== h.to_status
                      ? <>{leadStatusT(h.from_status, t)} → <strong>{leadStatusT(h.to_status, t)}</strong></>
                      : !h.from_status
                        ? <>{h.actor_role === 'customer' || !h.actor_role ? 'Khách gửi yêu cầu' : 'Tạo lead'}</>
                        : h.actor_role === 'admin' ? <>Quản trị viên cập nhật phân công</> : <>Tiếp nhận lead</>}
                    <small>{fmtDateTime(h.created_at)}{h.actor_name ? ` · ${h.actor_name}` : ''}</small>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </aside>
      </div>
    </div>
  );
}
