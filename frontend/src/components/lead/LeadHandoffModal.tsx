/**
 * Reusable lead handoff modal — exact LeadCreate contract:
 * name, phone, session_id, interested_vehicle_ids.
 */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { createLead } from '../../api/leadApi';
import { ensureSessionExists } from '../../api/sessionApi';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/authStore';
import { apiErrorMessage } from '../../lib/api';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import type { LeadResponse } from '../../types/api';

interface Props {
  open: boolean;
  onClose: () => void;
  vehicleId?: string;
  defaultVariantId?: string;
}

export function LeadHandoffModal({ open, onClose, vehicleId }: Props) {
  const { t } = useTranslation();
  const sessionId = useAppStore((s) => s.sessionId);
  const setSessionId = useAppStore((s) => s.setSessionId);
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [contactTime, setContactTime] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<LeadResponse | null>(null);
  // One idempotency key per form attempt, reused on retry/double-click
  // so exactly one lead is created.
  const [idempotencyKey] = useState(
    () => `lead-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );

  function close() {
    setError(null);
    setDone(null);
    onClose();
  }

  function ensureSession(): string {
    if (sessionId) return sessionId;
    const fresh = `session-${Date.now()}`;
    setSessionId(fresh);
    return fresh;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!vehicleId) {
      setError(t('lead.noCar'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const sid = ensureSession();
      // Backend requires a persisted session row for lead handoff.
      await ensureSessionExists(sid);
      const lead = await createLead({
        name: name.trim(),
        phone: phone.trim(),
        session_id: sid,
        interested_vehicle_ids: [vehicleId],
        email: email.trim() || undefined,
        preferred_contact_time: contactTime.trim() || undefined,
        idempotency_key: idempotencyKey,
      });
      setDone(lead);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal isOpen={open} onClose={close} title={t('lead.handoffTitle')} subtitle={t('lead.handoffSub')}>
      {!user ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ margin: 0 }}>{t('lead.loginToSend')}</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <Link to="/login" onClick={close}>
              <Button variant="primary">{t('common.login')}</Button>
            </Link>
            <Link to="/register" onClick={close}>
              <Button variant="secondary">{t('common.register')}</Button>
            </Link>
          </div>
        </div>
      ) : done ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p>{t('lead.doneTitle')}</p>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>{t('lead.reqCode')} <strong>{done.lead_id}</strong></li>
            <li>{t('lead.status')} <strong>{done.status}</strong></li>
            <li>{t('lead.car')} <strong>{done.interested_vehicle_ids.join(', ')}</strong></li>
          </ul>
          <Button
            variant="primary"
            onClick={() => navigate('/my-leads', { state: { lead: done } })}
          >
            {t('lead.seeMine')}
          </Button>
        </div>
      ) : (
        <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Input label={t('lead.name')} value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
          <Input
            label={t('lead.phone')}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
            autoComplete="tel"
            placeholder="09xxxxxxxx"
          />
          <Input
            label={t('lead.email', { defaultValue: 'Email (không bắt buộc)' })}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            placeholder="ban@example.com"
          />
          <Input
            label={t('lead.contactTime', { defaultValue: 'Thời gian liên hệ mong muốn' })}
            value={contactTime}
            onChange={(e) => setContactTime(e.target.value)}
            placeholder={t('lead.contactTimePh', { defaultValue: 'VD: sáng mai 9h–11h' })}
          />
          {error && <p role="alert" style={{ color: '#b42318', margin: 0 }}>{error}</p>}
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? t('lead.sending') : t('lead.send')}
          </Button>
        </form>
      )}
    </Modal>
  );
}
