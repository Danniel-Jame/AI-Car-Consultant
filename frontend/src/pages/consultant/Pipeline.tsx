/**
 * Kanban view of the lead page: one column per consultation stage. Moves that
 * need the consultant's input (classification for "Đã tư vấn", the test-drive
 * decision for "Hoàn tất") open the lead; only "Không liên hệ được" can be
 * dropped directly. The backend stays the source of truth.
 * The lead page owns loading and filtering and passes the visible leads in.
 */
import { useMemo, useState, type DragEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { updateAdminLeadStatus } from '../../api/adminApi';
import { updateLeadStatus } from '../../api/leadApi';
import { apiErrorMessage } from '../../lib/api';
import { leadStatusT } from '../../lib/consultantLabels';
import { LEAD_STAGES, LEAD_TRANSITIONS, leadStage, vehicleLabel } from '../../lib/consultantTheme';
import type { LeadStage, LeadStatus } from '../../types/api';
import { AiBadge } from '../../components/staff/AiBadge';

/** Stages reached only through the lead's form, with the menu wording that opens it. */
const NEEDS_FORM: Partial<Record<LeadStage, string>> = { consulted: 'Ghi kết quả tư vấn…', completed: 'Đóng lead…' };

export type KanbanCard = { lead_id: string; name: string; phone: string; status: string; updated_at: string; interested_vehicle_ids: string[]; consultant_name?: string | null; source?: string | null };
type Card = KanbanCard;

const DAY_MS = 86_400_000;

export function LeadKanban({ leads, isAdmin, names, refresh }: {
  leads: Card[];
  isAdmin: boolean;
  names: Record<string, string>;
  refresh: () => void;
}) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  // Optimistic moves until the next poll confirms them.
  const [moved, setMoved] = useState<Record<string, LeadStatus>>({});
  const [dragging, setDragging] = useState<Card | null>(null);
  const [overColumn, setOverColumn] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const current = (lead: Card): string => moved[lead.lead_id] ?? lead.status;
  const columns = useMemo(() => LEAD_STAGES.map((stage) => ({
    ...stage,
    leads: leads
      .filter((l) => leadStage(moved[l.lead_id] ?? l.status) === stage.key)
      .sort((a, b) => +new Date(b.updated_at) - +new Date(a.updated_at)),
  })), [leads, moved]);

  const nextStages = (lead: Card): LeadStage[] => LEAD_TRANSITIONS[leadStage(current(lead))] ?? [];
  // A drop needs no extra input: only the early close.
  const canMove = (lead: Card, target: string) => target === 'lost' && nextStages(lead).includes('lost');

  async function move(lead: Card, target: LeadStatus) {
    if (!canMove(lead, target)) {
      const from = leadStatusT(leadStage(current(lead)), t);
      const to = leadStatusT(target, t);
      setMessage({ tone: 'error', text: `Không thể chuyển trực tiếp từ "${from}" sang "${to}". Mở lead để ghi kết quả.` });
      return;
    }
    setMoved((prev) => ({ ...prev, [lead.lead_id]: target }));
    try {
      await (isAdmin ? updateAdminLeadStatus(lead.lead_id, target) : updateLeadStatus(lead.lead_id, target));
      setMessage({ tone: 'ok', text: `Đã chuyển ${lead.name} sang "${leadStatusT(target, t)}".` });
      refresh();
    } catch (err) {
      setMoved((prev) => {
        const next = { ...prev };
        delete next[lead.lead_id];
        return next;
      });
      setMessage({ tone: 'error', text: apiErrorMessage(err) });
    }
  }

  const onDrop = (event: DragEvent, target: LeadStatus) => {
    event.preventDefault();
    setOverColumn(null);
    if (dragging) void move(dragging, target);
    setDragging(null);
  };

  return (
    <>
      {message && (
        <p role={message.tone === 'error' ? 'alert' : 'status'} className={`consult__notice consult__notice--${message.tone}`}>
          {message.text}
          <button type="button" aria-label="Đóng thông báo" onClick={() => setMessage(null)}>×</button>
        </p>
      )}
      <div className="kanban" aria-label="Pipeline theo trạng thái">
        {columns.map((col) => {
          const droppable = dragging ? canMove(dragging, col.key) : false;
          return (
            <section
              key={col.key}
              className={`kanban__col${dragging ? (droppable ? ' is-droppable' : ' is-blocked') : ''}${overColumn === col.key && droppable ? ' is-over' : ''}`}
              aria-label={`${leadStatusT(col.key, t)}: ${col.leads.length} lead`}
              onDragOver={(e) => {
                if (!droppable) return;
                e.preventDefault();
                setOverColumn(col.key);
              }}
              onDragLeave={() => setOverColumn((c) => (c === col.key ? null : c))}
              onDrop={(e) => onDrop(e, col.key)}
            >
              <header className="kanban__head" style={{ borderTopColor: col.color }}>
                <span className="kanban__dot" style={{ background: col.color }} />
                <h2>{leadStatusT(col.key, t)}</h2>
                <span className="kanban__count tnum" style={{ color: col.color, background: col.bg }}>{col.leads.length}</span>
              </header>
              <div className="kanban__cards">
                {col.leads.length === 0 && <p className="kanban__empty">Trống</p>}
                {col.leads.map((lead) => {
                  const targets = nextStages(lead).filter((t) => t === 'lost' || NEEDS_FORM[t]);
                  const idle = Math.floor((Date.now() - new Date(lead.updated_at).getTime()) / DAY_MS);
                  return (
                    <article
                      key={lead.lead_id}
                      className={`kanban__card${dragging?.lead_id === lead.lead_id ? ' is-dragging' : ''}`}
                      draggable={targets.length > 0}
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', lead.lead_id);
                        setDragging(lead);
                      }}
                      onDragEnd={() => { setDragging(null); setOverColumn(null); }}
                    >
                      <span className="ai-name">
                        <Link to={`/staff/leads/${lead.lead_id}`} className="kanban__name">{lead.name}</Link>
                        <AiBadge source={lead.source} />
                      </span>
                      <span className="kanban__meta">{lead.phone}</span>
                      <span className="kanban__vehicles">🚗 {vehicleLabel(lead.interested_vehicle_ids, names)}</span>
                      {isAdmin && <span className="kanban__meta">{lead.consultant_name ? `Phụ trách: ${lead.consultant_name}` : 'Chưa có người nhận'}</span>}
                      <footer className="kanban__foot">
                        <small className={idle >= 7 && targets.length > 0 ? 'is-stale' : undefined}>{idle === 0 ? 'Cập nhật hôm nay' : `${idle} ngày trước`}</small>
                        {targets.length > 0 && (
                          <select
                            aria-label={`Chuyển ${lead.name} sang trạng thái`}
                            value=""
                            onChange={(e) => {
                              const target = e.target.value as LeadStage;
                              if (!target) return;
                              if (NEEDS_FORM[target]) navigate(`/staff/leads/${lead.lead_id}`);
                              else void move(lead, target);
                            }}
                          >
                            <option value="">Cập nhật…</option>
                            {targets.map((tgt) => (
                              <option key={tgt} value={tgt}>{NEEDS_FORM[tgt] ?? leadStatusT(tgt, t)}</option>
                            ))}
                          </select>
                        )}
                      </footer>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
