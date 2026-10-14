/**
 * The consultation workflow of one lead (customer decision 2026-10-14): a lead
 * is a call to make, not a sale.
 *
 *   Mới → Đã nhận → Đã tư vấn → Hoàn tất        ("Không liên hệ được" closes early)
 *
 * After the call the consultant classifies the customer (Tiềm năng cao / Đang
 * cân nhắc / Chưa có nhu cầu, optional note) → "Đã tư vấn". Closing records
 * whether a test drive was arranged → "Hoàn tất". The backend enforces the
 * same rules (src/services/lead.py `update_status`).
 */
import { useState } from 'react';
import { classificationVi } from '../../lib/consultantLabels';
import { CLASSIFICATIONS, leadStage } from '../../lib/consultantTheme';
import type { LeadOutcome } from '../../api/leadApi';
import type { LeadClassification, LeadResponse, LeadStage, TestDriveResponse } from '../../types/api';

const STEPS: Array<{ key: Exclude<LeadStage, 'lost'>; label: string; hint: string }> = [
  { key: 'new', label: 'Mới', hint: 'Chờ tư vấn viên nhận' },
  { key: 'claimed', label: 'Đã nhận', hint: 'Gọi tư vấn cho khách' },
  { key: 'consulted', label: 'Đã tư vấn', hint: 'Đã phân loại khách' },
  { key: 'completed', label: 'Hoàn tất', hint: 'Đã đóng lead' },
];

const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

export function LeadOutcome({ lead, drives, canAct, busy, onMove }: {
  lead: LeadResponse;
  drives: TestDriveResponse[];
  /** The viewer may work this lead (its consultant, or an admin). */
  canAct: boolean;
  busy: boolean;
  onMove: (status: LeadStage, outcome: LeadOutcome, ok: string) => void;
}) {
  const stage = leadStage(lead.status);
  const stepIndex = STEPS.findIndex((s) => s.key === stage);
  const [editing, setEditing] = useState(false);
  const [classification, setClassification] = useState<LeadClassification | ''>(lead.classification ?? '');
  const [note, setNote] = useState(lead.consultation_note ?? '');
  const hasDrive = drives.some((d) => d.status !== 'cancelled');
  const [drive, setDrive] = useState<'' | 'yes' | 'no'>(lead.test_drive_confirmed == null ? (hasDrive ? 'yes' : '') : lead.test_drive_confirmed ? 'yes' : 'no');
  const [error, setError] = useState<string | null>(null);

  function saveConsultation() {
    if (!classification) {
      setError('Chọn mức độ tiềm năng của khách.');
      return;
    }
    setError(null);
    setEditing(false);
    onMove('consulted', { classification, consultation_note: note.trim() }, stage === 'consulted' ? 'Đã cập nhật kết quả tư vấn.' : 'Đã lưu kết quả tư vấn.');
  }

  function close() {
    if (!drive) {
      setError('Cho biết khách có lịch lái thử hay không.');
      return;
    }
    setError(null);
    onMove('completed', { test_drive_confirmed: drive === 'yes' }, 'Đã hoàn tất và đóng lead.');
  }

  const consultForm = (
    <div className="lo-form">
      <fieldset className="lo-fieldset">
        <legend>Mức độ tiềm năng</legend>
        <div className="lo-choices">
        {CLASSIFICATIONS.map((c) => (
          <label key={c.key} className={`lo-choice${classification === c.key ? ' is-active' : ''}`}>
            <input type="radio" name="lead-class" value={c.key} checked={classification === c.key} onChange={() => setClassification(c.key)} />
            <span className={`lo-choice__dot lo-choice__dot--${c.key}`} aria-hidden="true" />
            <span className="lo-choice__text"><strong>{c.label}</strong><small>{c.hint}</small></span>
          </label>
        ))}
        </div>
      </fieldset>
      <label className="lo-note">
        <span>Ghi chú cuộc gọi <small>(không bắt buộc)</small></span>
        <textarea value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ: muốn lái thử VF 6 cuối tuần, quan tâm trả góp" />
      </label>
    </div>
  );

  return (
    <section className="consult__panel lo">
      <h3>Tư vấn khách hàng</h3>
      <ol className="lo-steps" aria-label="Tiến độ lead">
        {STEPS.map((s, i) => {
          const done = i < stepIndex || stage === 'completed';
          return (
          <li key={s.key} className={`${s.key === stage ? 'is-current' : ''}${done ? ' is-done' : ''}`} aria-current={s.key === stage ? 'step' : undefined}>
            <span className="lo-steps__dot" aria-hidden="true">{done ? '✓' : i + 1}</span>
            <strong>{s.label}</strong>
            <small>{s.hint}</small>
          </li>
          );
        })}
      </ol>

      {error && <p role="alert" className="consult__notice consult__notice--error">{error}</p>}

      {stage === 'new' && (
        <p className="lo-hint">Lead chưa có tư vấn viên nhận. Người nhận đầu tiên sẽ gọi tư vấn cho khách.</p>
      )}

      {stage === 'claimed' && (canAct ? (
        <div className="lo-body">
          <p className="lo-hint">Sau khi gọi cho khách, ghi lại mức độ tiềm năng để chuyển sang “Đã tư vấn”.</p>
          {consultForm}
          <div className="lo-actions">
            <button type="button" className="lo-btn lo-btn--primary" disabled={busy} onClick={saveConsultation}>Lưu kết quả tư vấn</button>
            <button type="button" className="lo-btn lo-btn--ghost" disabled={busy}
              onClick={() => window.confirm('Đóng lead vì không liên hệ được khách?') && onMove('lost', {}, 'Đã đóng lead: không liên hệ được.')}>
              Không liên hệ được khách
            </button>
          </div>
        </div>
      ) : <p className="lo-hint">Tư vấn viên đã nhận và sẽ gọi cho khách.</p>)}

      {(stage === 'consulted' || stage === 'completed') && (
        <div className="lo-body">
          {editing && canAct && stage === 'consulted' ? (
            <>
              {consultForm}
              <div className="lo-actions">
                <button type="button" className="lo-btn lo-btn--primary" disabled={busy} onClick={saveConsultation}>Lưu thay đổi</button>
                <button type="button" className="lo-btn lo-btn--ghost" onClick={() => { setEditing(false); setClassification(lead.classification ?? ''); setNote(lead.consultation_note ?? ''); }}>Hủy</button>
              </div>
            </>
          ) : (
            <dl className="lo-summary">
              <div>
                <dt>Mức độ tiềm năng</dt>
                <dd><span className={`class-pill class-pill--${lead.classification}`}>{classificationVi(lead.classification)}</span></dd>
              </div>
              <div>
                <dt>Lái thử</dt>
                <dd>{lead.test_drive_confirmed == null ? 'Chưa xác nhận' : lead.test_drive_confirmed ? 'Có lịch lái thử' : 'Không lái thử'}</dd>
              </div>
              <div>
                <dt>{stage === 'completed' ? 'Đóng lúc' : 'Tư vấn lúc'}</dt>
                <dd>{fmt(stage === 'completed' ? lead.closed_at : lead.consulted_at) || '—'}</dd>
              </div>
              {lead.consultation_note && (
                <div className="lo-summary__wide">
                  <dt>Ghi chú cuộc gọi</dt>
                  <dd className="lo-summary__note">{lead.consultation_note}</dd>
                </div>
              )}
              {canAct && stage === 'consulted' && (
                <div className="lo-summary__edit"><button type="button" className="consult__linkbtn" onClick={() => setEditing(true)}>Sửa phân loại</button></div>
              )}
            </dl>
          )}

          {stage === 'consulted' && canAct && !editing && (
            <div className="lo-close">
              <h4>Đóng lead</h4>
              <fieldset className="lo-fieldset">
                <legend>Khách có lịch lái thử không?</legend>
                <div className="lo-choices lo-choices--two">
                {([['yes', 'Có lịch lái thử', hasDrive ? 'Khách đã đặt lịch trên hệ thống' : 'Đã hẹn lịch với khách'], ['no', 'Không lái thử', 'Khách chưa muốn lái thử']] as const).map(([value, label, hint]) => (
                  <label key={value} className={`lo-choice${drive === value ? ' is-active' : ''}`}>
                    <input type="radio" name="lead-drive" value={value} checked={drive === value} onChange={() => setDrive(value)} />
                    <span className="lo-choice__text"><strong>{label}</strong><small>{hint}</small></span>
                  </label>
                ))}
                </div>
              </fieldset>
              <div className="lo-actions">
                <button type="button" className="lo-btn lo-btn--primary" disabled={busy} onClick={close}>Hoàn tất & đóng lead</button>
              </div>
            </div>
          )}
        </div>
      )}

      {stage === 'lost' && (
        <p className="lo-closed">Không liên hệ được khách · đóng lúc {fmt(lead.closed_at ?? lead.updated_at)}</p>
      )}
    </section>
  );
}
