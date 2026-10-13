/**
 * Lead dossier for staff. One screen answers: who is this, what do they
 * need, what did the AI suggest, what happens next. Consultants act on
 * their own leads; admins read any lead and can reassign it.
 *
 * Decisions use fixed choices (status stepper, note presets, variant
 * dropdowns) so records stay comparable across consultants.
 */
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAsync, useAsyncRetry } from 'react-use';
import { getLeadContext, scheduleTestDrive, submitReview, updateLeadStatus, updateTestDriveStatus } from '../../api/leadApi';
import { assignAdminLead, fetchAdminConsultants, fetchAdminLeadContext, rerouteAdminLead } from '../../api/adminApi';
import { listVehicles } from '../../api/catalogApi';
import { apiErrorMessage } from '../../lib/api';
import { chargingLabelT, formatDistanceKm, formatPriceVnd, usageLabelT } from '../../lib/format';
import { driveStatusVi, leadStatusVi, reviewStatusVi } from '../../lib/consultantLabels';
import { LEAD_TRANSITIONS, leadStage } from '../../lib/consultantTheme';
import { ASSIGNMENT_REASON_LABELS, CITY_LABELS, LEAD_SOURCE_LABELS, timeSlotLabel } from '../../lib/slots';
import { useAuthStore } from '../../store/authStore';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';
import type { LeadStatus, ReviewStatus, TestDriveStatus } from '../../types/api';
import './staffPages.css';

const STEPS: Array<{ key: Exclude<LeadStatus, 'lost' | 'scheduled'>; label: string; hint: string }> = [
  { key: 'new', label: 'Mới', hint: 'Vừa tiếp nhận' },
  { key: 'contacted', label: 'Đã liên hệ', hint: 'Đã gọi / nhắn khách' },
  { key: 'qualified', label: 'Tiềm năng', hint: 'Rõ nhu cầu, có lịch' },
  { key: 'converted', label: 'Đã chuyển đổi', hint: 'Chốt bán thành công' },
];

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

const fmtDateTime = (iso: string) => new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const fmtDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });

export function StaffLeadDetail() {
  const { t } = useTranslation();
  const { leadId = '' } = useParams();
  const isAdmin = useAuthStore((s) => s.user?.role === 'admin');
  const context = useAsyncRetry(() => (isAdmin ? fetchAdminLeadContext(leadId) : getLeadContext(leadId)), [leadId, isAdmin]);
  const catalog = useAsync(() => listVehicles({ page_size: 100, include_inactive: true }), []);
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

  if (context.loading && !context.value) return <Spinner label="Đang tải hồ sơ lead…" />;
  if (context.error || !context.value) {
    return (
      <EmptyState
        title="Không tải được lead"
        description={context.error ? apiErrorMessage(context.error) : undefined}
        action={<Link to="/staff/leads"><Button variant="secondary">Về danh sách lead</Button></Link>}
      />
    );
  }

  const ctx = context.value;
  const lead = ctx.lead;
  const stage = leadStage(lead.status);
  const stepIndex = STEPS.findIndex((s) => s.key === stage);
  const allowed = LEAD_TRANSITIONS[lead.status] ?? [];
  const review = ctx.recommendation_review;
  const canAct = !isAdmin;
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
    profile.budget_max_vnd ? { label: 'Ngân sách tối đa', value: formatPriceVnd(profile.budget_max_vnd) } : null,
    profile.seat_count ? { label: 'Số chỗ', value: `${profile.seat_count} chỗ` } : null,
    profile.usage || profile.usage_modes?.length ? { label: 'Mục đích', value: usageLabelT(profile.usage ?? profile.usage_modes?.[0], t) } : null,
    profile.daily_distance_km ? { label: 'Quãng đường/ngày', value: formatDistanceKm(profile.daily_distance_km) } : null,
    profile.charging_availability ? { label: 'Điều kiện sạc', value: chargingLabelT(profile.charging_availability, t) } : null,
  ].filter((x): x is { label: string; value: string } => Boolean(x));

  const recIds = review?.ai_variant_ids?.length ? review.ai_variant_ids : ctx.session.recommended_variant_ids ?? [];
  const reasonsFor = (id: string) => {
    const entry = review?.ai_recommendations.find((r) => (r as { variant_id?: string }).variant_id === id) as { match_reasons?: unknown } | undefined;
    return Array.isArray(entry?.match_reasons) ? (entry!.match_reasons as unknown[]).map(String) : [];
  };
  const nextHint = review?.status === 'pending' && recIds.length > 0
    ? 'Duyệt đề xuất AI trước khi gọi khách.'
    : stage === 'new' ? 'Liên hệ khách và chuyển sang “Đã liên hệ”.'
      : ctx.test_drive_requests.length === 0 && stage !== 'converted' && stage !== 'lost' ? 'Mời khách đặt lịch lái thử tại showroom.'
        : stage === 'qualified' ? 'Chỉ đánh dấu “Đã chuyển đổi” khi đã chốt bán.' : null;

  return (
    <div className="consult__page">
      <Link to="/staff/leads" className="st-back">← Danh sách lead</Link>

      <div className="st-hero">
        <div>
          <h2>{lead.name}</h2>
          <p>
            {LEAD_SOURCE_LABELS[lead.source ?? ''] ?? 'Yêu cầu tư vấn'} · tạo {fmtDateTime(lead.created_at)}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className={`status-pill status-pill--${lead.status}`}>{leadStatusVi(lead.status)}</span>
          {ctx.showroom && <span className="st-chip">{ctx.showroom.name}</span>}
          <a className="v-btn v-btn--light" href={`tel:${lead.phone}`} style={{ minHeight: 40 }}>Gọi {lead.phone}</a>
        </div>
      </div>

      {error && <p role="alert" className="consult__notice consult__notice--error">{error}</p>}
      {notice && <p role="status" className="consult__notice consult__notice--ok">{notice}</p>}

      <div className="st-detail">
        <div className="st-detail__main">
          <Panel title="Tiến độ" aside={nextHint && canAct ? <small className="consult__muted">Gợi ý: {nextHint}</small> : undefined}>
            <div className="st-stepper" role="group" aria-label="Trạng thái lead">
              {STEPS.map((s, i) => {
                const isCurrent = s.key === stage;
                const isNext = canAct && allowed.includes(s.key);
                return (
                  <button
                    key={s.key}
                    type="button"
                    className={`st-step${isCurrent ? ' is-current' : ''}${i < stepIndex ? ' is-done' : ''}${isNext ? ' is-next' : ''}`}
                    disabled={!isNext || busy}
                    aria-current={isCurrent ? 'step' : undefined}
                    onClick={() => isNext && void run(() => updateLeadStatus(leadId, s.key), `Đã chuyển sang “${s.label}”.`)}
                  >
                    <small>{i < stepIndex ? 'Đã qua' : isCurrent ? 'Hiện tại' : isNext ? 'Bấm để chuyển' : `Bước ${i + 1}`}</small>
                    <strong>{s.label}</strong>
                    <small>{s.hint}</small>
                  </button>
                );
              })}
            </div>
            {stage === 'lost' && <p className="consult__muted" style={{ marginTop: 10 }}>Lead đã kết thúc (khách không tiếp tục).</p>}
            {canAct && allowed.includes('lost') && (
              <div className="st-lost">
                <span>Khách không còn nhu cầu?</span>
                <button type="button" className="consult__linkbtn" disabled={busy}
                  onClick={() => window.confirm('Đánh dấu lead này là “Đã mất”? Thao tác không thể hoàn tác.') && void run(() => updateLeadStatus(leadId, 'lost'), 'Đã đánh dấu lead đã mất.')}>
                  Đánh dấu đã mất
                </button>
              </div>
            )}
          </Panel>

          <Panel title="Nhu cầu khách hàng">
            {needs.length > 0 ? (
              <div className="st-needs">
                {needs.map((n) => <div key={n.label} className="st-need"><small>{n.label}</small><strong>{n.value}</strong></div>)}
              </div>
            ) : (
              <p className="consult__muted">Khách chưa chia sẻ nhu cầu qua trợ lý AI. Hãy hỏi ngân sách, số chỗ và quãng đường hằng ngày khi gọi.</p>
            )}
            {lead.interested_vehicle_ids.length > 0 && (
              <p style={{ margin: '14px 0 0', fontSize: 14 }}>
                <strong>Xe quan tâm:</strong>{' '}
                {lead.interested_vehicle_ids.map((id) => catalog.value?.items.find((v) => v.id === id)?.name ?? id).join(', ')}
              </p>
            )}
            {(ctx.session.compare_variant_ids?.length ?? 0) > 1 && (
              <p className="consult__muted" style={{ marginTop: 6 }}>Đã so sánh: {ctx.session.compare_variant_ids!.map(variantName).join(' · ')}</p>
            )}
          </Panel>

          <Panel title="Đề xuất của AI" aside={review && recIds.length > 0 ? <span className={`status-pill status-pill--${review.status}`}>{reviewStatusVi(review.status)}</span> : undefined}>
            {recIds.length === 0 ? (
              <p className="consult__muted">Chưa có đề xuất từ trợ lý AI cho lead này.</p>
            ) : (
              <ul className="st-recs">
                {recIds.map((id) => (
                  <li key={id} className="st-rec">
                    <strong>{variantName(id)}</strong>
                    {variants.get(id)?.price ? <span>{formatPriceVnd(variants.get(id)!.price)}</span> : null}
                    {reasonsFor(id).length > 0 && <em>✓ {reasonsFor(id).join(' · ')}</em>}
                  </li>
                ))}
              </ul>
            )}
            {review && review.status !== 'pending' && (
              <div className="st-review">
                {review.approved_variant_ids.length > 0 && <p style={{ margin: 0 }}><strong>Phiên bản chốt tư vấn:</strong> {review.approved_variant_ids.map(variantName).join(', ')}</p>}
                {review.consultant_note && <p style={{ margin: 0 }}><strong>Ghi chú:</strong> {review.consultant_note}</p>}
                {review.reviewed_at && <small>Duyệt lúc {fmtDateTime(review.reviewed_at)}</small>}
              </div>
            )}
            {review && review.status === 'pending' && recIds.length > 0 && canAct && (
              <div className="st-review">
                <div className="st-decision" role="group" aria-label="Quyết định">
                  {(['approved', 'adjusted', 'rejected'] as const).map((d) => (
                    <button key={d} type="button" aria-pressed={decision === d} onClick={() => { setDecision(d); setPreset(''); }}>
                      {d === 'approved' ? 'Giữ đề xuất' : d === 'adjusted' ? 'Điều chỉnh' : 'Từ chối'}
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
                            {v.variants.map((x) => <option key={x.id} value={x.id}>{x.name}{x.price_vnd ? ` · ${formatPriceVnd(x.price_vnd)}` : ''}</option>)}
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
                <small>Ghi chú nội bộ của tư vấn viên, không phải thông số catalog chính thức.</small>
                <div><Button variant="primary" disabled={busy} onClick={submitDecision}>Lưu quyết định</Button></div>
              </div>
            )}
          </Panel>

          <Panel title="Lịch lái thử">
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
                        <span>{fmtDate(d.requested_date)}{d.preferences?.preferred_time ? ` · ${timeSlotLabel(d.preferences.preferred_time)}` : ''}</span>
                        <span>{d.showroom_name ?? d.preferences?.preferred_location ?? 'Chưa chọn showroom'}</span>
                        {d.preferences?.note && <span>“{d.preferences.note}”</span>}
                      </div>
                      <div className="st-drive__actions">
                        <span className={`status-pill status-pill--drive status-pill--${status}`}>{driveStatusVi(status)}</span>
                        {canAct && status === 'requested' && <Button size="sm" variant="primary" disabled={busy} onClick={() => void run(() => scheduleTestDrive(d.id), 'Đã xác nhận lịch lái thử.')}>Xác nhận lịch</Button>}
                        {canAct && status === 'scheduled' && <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(() => updateTestDriveStatus(d.id, 'completed'), 'Đã ghi nhận hoàn thành.')}>Hoàn thành</Button>}
                        {canAct && (status === 'requested' || status === 'scheduled') && <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(() => updateTestDriveStatus(d.id, 'cancelled'), 'Đã hủy lịch.')}>Hủy</Button>}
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
        </div>

        <aside className="st-detail__side">
          <Panel title="Liên hệ">
            <dl className="st-kv">
              <dt>Họ tên</dt><dd>{contact?.full_name ?? lead.name}</dd>
              <dt>Điện thoại</dt><dd><a href={`tel:${lead.phone}`}>{lead.phone}</a></dd>
              {(lead.email ?? contact?.email) && <><dt>Email</dt><dd><a href={`mailto:${lead.email ?? contact?.email}`}>{lead.email ?? contact?.email}</a></dd></>}
              {lead.preferred_contact_time && <><dt>Khung liên hệ</dt><dd>{timeSlotLabel(lead.preferred_contact_time)}</dd></>}
              {contact?.city && <><dt>Khu vực</dt><dd>{CITY_LABELS[contact.city] ?? contact.city}</dd></>}
            </dl>
          </Panel>

          <Panel title="Phân bổ">
            <dl className="st-kv">
              <dt>Showroom</dt><dd>{ctx.showroom ? <>{ctx.showroom.name}<br /><small className="consult__muted">{ctx.showroom.address}</small></> : 'Chưa chọn'}</dd>
              <dt>Phụ trách</dt><dd>{ctx.consultant?.name ?? 'Chưa phân bổ'}</dd>
              <dt>Cách phân bổ</dt><dd>{ASSIGNMENT_REASON_LABELS[lead.assignment_reason ?? 'unassigned'] ?? lead.assignment_reason}</dd>
            </dl>
            {isAdmin && (
              <div style={{ display: 'grid', gap: 8, marginTop: 14 }}>
                <select
                  className="consult__select"
                  value={ctx.consultant?.id ?? ''}
                  disabled={busy}
                  aria-label="Phân công tư vấn viên"
                  onChange={(e) => void run(() => assignAdminLead(leadId, e.target.value || null), 'Đã phân công lại.')}
                >
                  <option value="">— Chưa phân bổ —</option>
                  {(consultants.value ?? []).filter((c) => c.active).map((c) => (
                    <option key={c.id} value={c.id}>{c.full_name ?? c.username}{c.showroom_name ? ` · ${c.showroom_name}` : ''}</option>
                  ))}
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
                      ? <>{leadStatusVi(h.from_status)} → <strong>{leadStatusVi(h.to_status)}</strong></>
                      : h.from_status ? <>Cập nhật phân công</> : <>Tiếp nhận lead</>}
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
