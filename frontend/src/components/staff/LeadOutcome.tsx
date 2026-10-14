/**
 * The consultation workflow of one lead (customer decision 2026-10-14): a lead
 * is a call to make, not a sale.
 *
 *   Mới → Đã nhận → Đã tư vấn → Hoàn tất        ("Không liên hệ được" closes early)
 *
 * After the call the consultant classifies the customer (Tiềm năng cao / Đang
 * cân nhắc / Chưa có nhu cầu, optional note) → "Đã tư vấn".
 *
 * Closing is the last step and lives at the bottom of the dossier (LeadClose):
 * every test drive must be completed or cancelled first, "test drive arranged"
 * is read from the drive list, and a closed lead is read-only (customer request
 * 2026-10-14). The backend enforces the same rules (src/services/lead.py).
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { classificationT, leadStatusT } from '../../lib/consultantLabels';
import { CLASSIFICATIONS, leadStage } from '../../lib/consultantTheme';
import { toUILang } from '../../lib/format';
import type { LeadOutcome } from '../../api/leadApi';
import type { LeadClassification, LeadResponse, LeadStage, TestDriveResponse } from '../../types/api';

const STEPS: Array<{ key: Exclude<LeadStage, 'lost'>; label: string; hint: string }> = [
  { key: 'new', label: 'Mới', hint: 'Chờ tư vấn viên nhận' },
  { key: 'claimed', label: 'Đã nhận', hint: 'Gọi tư vấn cho khách' },
  { key: 'consulted', label: 'Đã tư vấn', hint: 'Đã phân loại khách' },
  { key: 'completed', label: 'Hoàn tất', hint: 'Đã đóng lead' },
];

function useLocaleDate() {
  const { i18n } = useTranslation();
  const locale = toUILang(i18n.language) === 'en' ? 'en-US' : 'vi-VN';
  return (iso?: string | null) => (iso ? new Date(iso).toLocaleString(locale, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
}

export function LeadOutcome({ lead, canAct, busy, onMove }: {
  lead: LeadResponse;
  /** The viewer may work this lead (its consultant, or an admin) and it is still open. */
  canAct: boolean;
  busy: boolean;
  onMove: (status: LeadStage, outcome: LeadOutcome, ok: string) => void;
}) {
  const stage = leadStage(lead.status);
  const { t } = useTranslation();
  const fmt = useLocaleDate();
  const stepIndex = STEPS.findIndex((s) => s.key === stage);
  const [editing, setEditing] = useState(false);
  const [classification, setClassification] = useState<LeadClassification | ''>(lead.classification ?? '');
  const [note, setNote] = useState(lead.consultation_note ?? '');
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

  const consultForm = (
    <div className="lo-form">
      <fieldset className="lo-fieldset">
        <legend>Mức độ tiềm năng</legend>
        <div className="lo-choices">
        {CLASSIFICATIONS.map((c) => (
          <label key={c.key} className={`lo-choice${classification === c.key ? ' is-active' : ''}`}>
            <input type="radio" name="lead-class" value={c.key} checked={classification === c.key} onChange={() => setClassification(c.key)} />
            <span className={`lo-choice__dot lo-choice__dot--${c.key}`} aria-hidden="true" />
            <span className="lo-choice__text"><strong>{classificationT(c.key, t)}</strong><small>{c.hint}</small></span>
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
            <strong>{leadStatusT(s.key, t)}</strong>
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
                <dd><span className={`class-pill class-pill--${lead.classification}`}>{classificationT(lead.classification, t)}</span></dd>
              </div>
              {stage === 'completed' && (
                <div>
                  <dt>Lái thử</dt>
                  <dd>{lead.test_drive_confirmed ? 'Có lái thử' : 'Không lái thử'}</dd>
                </div>
              )}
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

        </div>
      )}

    </section>
  );
}

const OPEN_DRIVES = new Set(['requested', 'scheduled']);

/**
 * The last panel of the dossier: closing the lead. "Không liên hệ được" while
 * the call is pending, "Hoàn tất" after the consultation. Every test drive in
 * the list above must be completed or cancelled first; whether the customer
 * drove is read from that list, not asked again.
 */
export function LeadClose({ lead, drives, canAct, busy, onMove }: {
  lead: LeadResponse;
  drives: TestDriveResponse[];
  canAct: boolean;
  busy: boolean;
  onMove: (status: LeadStage, outcome: LeadOutcome, ok: string) => void;
}) {
  const stage = leadStage(lead.status);
  const { t } = useTranslation();
  const fmt = useLocaleDate();
  const open = drives.filter((d) => OPEN_DRIVES.has(d.status ?? 'requested'));
  const drove = Boolean(lead.test_drive_confirmed) || drives.some((d) => d.status === 'completed');

  if (stage === 'completed' || stage === 'lost') {
    return (
      <section className="consult__panel lo-final is-closed" aria-labelledby="lo-final-title">
        <h3 id="lo-final-title">Lead đã đóng</h3>
        <p className="lo-final__line">
          <span className={`status-pill status-pill--${stage}`}>{leadStatusT(stage, t)}</span>
          {stage === 'completed' && <span>{lead.test_drive_confirmed ? 'Có lái thử' : 'Không lái thử'}</span>}
          <span>Đóng lúc {fmt(lead.closed_at ?? lead.updated_at)}</span>
        </p>
        <p className="lo-hint">Lead đã đóng nên chỉ còn xem được. Khách gửi yêu cầu mới sẽ tạo một lead mới.</p>
      </section>
    );
  }
  if (!canAct || stage === 'new') return null;

  const blocked = open.length > 0;
  return (
    <section className="consult__panel lo-final" aria-labelledby="lo-final-title">
      <h3 id="lo-final-title">Đóng lead</h3>
      <p className="lo-hint">Bước cuối cùng. Sau khi đóng, lead chỉ còn xem được, không chỉnh sửa hay thao tác thêm.</p>
      {drives.length > 0 && (
        <p className="lo-final__line">
          <span>Lái thử:</span>
          <strong>{drove ? 'Có lái thử' : blocked ? 'Đang chờ kết quả lịch' : 'Không lái thử'}</strong>
          <small>(lấy từ danh sách lịch lái thử)</small>
        </p>
      )}
      {blocked && (
        <p className="consult__notice consult__notice--error" role="note">
          Còn {open.length} lịch lái thử chưa xong. Đánh dấu “Hoàn thành” hoặc “Hủy” ở mục Lịch lái thử trước khi đóng lead.
        </p>
      )}
      <div className="lo-actions">
        {stage === 'consulted' && (
          <button type="button" className="lo-btn lo-btn--primary" disabled={busy || blocked}
            onClick={() => window.confirm('Hoàn tất và đóng lead? Sau khi đóng sẽ không chỉnh sửa được nữa.')
              && onMove('completed', {}, 'Đã hoàn tất và đóng lead.')}>
            Hoàn tất & đóng lead
          </button>
        )}
        {stage === 'claimed' && (
          <button type="button" className="lo-btn lo-btn--ghost" disabled={busy || blocked}
            onClick={() => window.confirm('Đóng lead vì không liên hệ được khách? Sau khi đóng sẽ không chỉnh sửa được nữa.')
              && onMove('lost', {}, 'Đã đóng lead: không liên hệ được.')}>
            Không liên hệ được khách
          </button>
        )}
      </div>
    </section>
  );
}
