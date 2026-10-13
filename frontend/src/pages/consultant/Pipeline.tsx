/**
 * Lead pipeline (Kanban): one column per stage. Drag a card onto a column, or
 * use its "Chuyển sang" menu, to change status. Only transitions the backend
 * accepts are offered; the backend stays the source of truth.
 * Consultants see their own leads; admins see and move every lead.
 */
import { useMemo, useState, type DragEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAsyncRetry } from 'react-use';
import { fetchAdminLeads, updateAdminLeadStatus } from '../../api/adminApi';
import { updateLeadStatus } from '../../api/leadApi';
import { useAuthStore } from '../../store/authStore';
import { apiErrorMessage } from '../../lib/api';
import { LEAD_STAGES, LEAD_TRANSITIONS, leadStage, useVehicleNames, vehicleLabel } from '../../lib/consultantTheme';
import { useConsultantLeads } from '../../layouts/StaffLayout';
import type { LeadStatus } from '../../types/api';

type Card = { lead_id: string; name: string; phone: string; status: string; updated_at: string; interested_vehicle_ids: string[]; consultant_name?: string | null };

const DAY_MS = 86_400_000;

export function ConsultantPipeline() {
  const isAdmin = useAuthStore((s) => s.user?.role === 'admin');
  const own = useConsultantLeads();
  const all = useAsyncRetry(() => (isAdmin ? fetchAdminLeads() : Promise.resolve([])), [isAdmin]);
  const leads: Card[] = useMemo(() => (isAdmin ? all.value ?? [] : own.leads), [isAdmin, all.value, own.leads]);
  const refresh = isAdmin ? all.retry : own.refresh;
  const names = useVehicleNames();
  // Optimistic moves until the next poll confirms them.
  const [moved, setMoved] = useState<Record<string, LeadStatus>>({});
  const [dragging, setDragging] = useState<Card | null>(null);
  const [overColumn, setOverColumn] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [query, setQuery] = useState('');

  const current = (lead: Card): string => moved[lead.lead_id] ?? lead.status;
  const columns = useMemo(() => {
    const q = query.trim().toLowerCase();
    const visible = leads.filter((l) => !q || l.name.toLowerCase().includes(q) || l.phone.includes(q));
    return LEAD_STAGES.map((stage) => ({
      ...stage,
      leads: visible
        .filter((l) => leadStage(moved[l.lead_id] ?? l.status) === stage.key)
        .sort((a, b) => +new Date(b.updated_at) - +new Date(a.updated_at)),
    }));
  }, [leads, moved, query]);

  const canMove = (lead: Card, target: string) => (LEAD_TRANSITIONS[current(lead)] ?? []).includes(target);

  async function move(lead: Card, target: LeadStatus) {
    if (!canMove(lead, target)) {
      const from = LEAD_STAGES.find((s) => s.key === leadStage(current(lead)))?.label;
      const to = LEAD_STAGES.find((s) => s.key === target)?.label;
      setMessage({ tone: 'error', text: `Không thể chuyển trực tiếp từ "${from}" sang "${to}".` });
      return;
    }
    setMoved((prev) => ({ ...prev, [lead.lead_id]: target }));
    try {
      await (isAdmin ? updateAdminLeadStatus(lead.lead_id, target) : updateLeadStatus(lead.lead_id, target));
      setMessage({ tone: 'ok', text: `Đã chuyển ${lead.name} sang "${LEAD_STAGES.find((s) => s.key === target)?.label}".` });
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
    <div className="consult__page">
      <header className="consult__page-head consult__page-head--row">
        <div>
          <h1>Pipeline khách hàng</h1>
          <p>{isAdmin ? 'Toàn bộ lead của hệ thống. ' : ''}Kéo thẻ sang cột kế tiếp để cập nhật trạng thái. Chỉ các bước chuyển hợp lệ mới được chấp nhận.</p>
        </div>
        <nav className="consult__view-switch" aria-label="Kiểu hiển thị">
          <Link to="/staff/leads">☰ Danh sách</Link>
          <Link to="/staff/pipeline" className="is-active" aria-current="page">🗂️ Pipeline</Link>
        </nav>
        <label className="consult__search">
          <span className="sr-only">Tìm lead</span>
          <input type="search" placeholder="Tìm theo tên hoặc SĐT" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={80} />
        </label>
      </header>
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
              aria-label={`${col.label}: ${col.leads.length} lead`}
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
                <h2>{col.label}</h2>
                <span className="kanban__count tnum" style={{ color: col.color, background: col.bg }}>{col.leads.length}</span>
              </header>
              <div className="kanban__cards">
                {col.leads.length === 0 && <p className="kanban__empty">Trống</p>}
                {col.leads.map((lead) => {
                  const targets = LEAD_TRANSITIONS[current(lead)] ?? [];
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
                      <Link to={`/staff/leads/${lead.lead_id}`} className="kanban__name">{lead.name}</Link>
                      <span className="kanban__meta">{lead.phone}</span>
                      <span className="kanban__vehicles">🚗 {vehicleLabel(lead.interested_vehicle_ids, names)}</span>
                      {isAdmin && <span className="kanban__meta">{lead.consultant_name ? `Phụ trách: ${lead.consultant_name}` : 'Chưa có người nhận'}</span>}
                      <footer className="kanban__foot">
                        <small className={idle >= 7 ? 'is-stale' : undefined}>{idle === 0 ? 'Cập nhật hôm nay' : `${idle} ngày trước`}</small>
                        {targets.length > 0 && (
                          <select
                            aria-label={`Chuyển ${lead.name} sang trạng thái`}
                            value=""
                            onChange={(e) => { if (e.target.value) void move(lead, e.target.value as LeadStatus); }}
                          >
                            <option value="">Chuyển sang…</option>
                            {targets.filter((t) => t !== 'scheduled').map((t) => (
                              <option key={t} value={t}>{LEAD_STAGES.find((s) => s.key === leadStage(t))?.label}</option>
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
    </div>
  );
}
