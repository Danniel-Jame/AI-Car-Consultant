/**
 * Reusable test-drive booking modal — exact TestDriveCreate contract.
 * Creates (or reuses, via backend idempotency) the linked lead.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { createTestDrive } from '../../api/leadApi';
import { ensureSessionExists } from '../../api/sessionApi';
import { listVehicles } from '../../api/catalogApi';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/authStore';
import { apiErrorMessage } from '../../lib/api';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import type { TestDriveResponse } from '../../types/api';

interface Props {
  open: boolean;
  onClose: () => void;
  vehicleId: string;
  defaultVariantId?: string;
}

export function TestDriveModal({ open, onClose, vehicleId, defaultVariantId }: Props) {
  const { t } = useTranslation();
  const sessionId = useAppStore((s) => s.sessionId);
  const setSessionId = useAppStore((s) => s.setSessionId);
  const user = useAuthStore((s) => s.user);
  const [variants, setVariants] = useState<Array<{ id: string; name: string }>>([]);
  const [variantId, setVariantId] = useState(defaultVariantId ?? '');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<TestDriveResponse | null>(null);
  const [idempotencyKey] = useState(
    () => `drive-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );

  useEffect(() => {
    if (!open) return;
    setVariantId(defaultVariantId ?? '');
    let cancelled = false;
    (async () => {
      try {
        const data = await listVehicles({ page_size: 50 });
        if (!cancelled) {
          const veh = data.items.find((v) => v.id === vehicleId);
          setVariants((veh?.variants ?? []).map((v) => ({ id: v.id, name: v.name })));
        }
      } catch {
        // keep empty; user can still submit a known variant id
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, vehicleId, defaultVariantId]);

  function close() {
    setError(null);
    setDone(null);
    onClose();
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      let sid = sessionId;
      if (!sid) {
        sid = `session-${Date.now()}`;
        setSessionId(sid);
      }
      await ensureSessionExists(sid);
      const res = await createTestDrive({
        name: name.trim(),
        phone: phone.trim(),
        session_id: sid,
        variant_id: variantId,
        requested_date: date,
        idempotency_key: idempotencyKey,
      });
      setDone(res);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal isOpen={open} onClose={close} title={t('lead.testTitle')} subtitle={t('lead.testSub')}>
      {!user ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ margin: 0 }}>{t('lead.loginToBook')}</p>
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
          <p>{t('lead.bookedTitle')}</p>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>{t('lead.bookCode')} <strong>{done.id}</strong></li>
            <li>{t('lead.version')} <strong>{done.variant_id}</strong></li>
            <li>{t('lead.date')} <strong>{done.requested_date}</strong></li>
          </ul>
          <Button variant="primary" onClick={close}>{t('lead.doneBtn')}</Button>
        </div>
      ) : (
        <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 600 }}>
            {t('lead.version')}
            <select
              value={variantId}
              onChange={(e) => setVariantId(e.target.value)}
              required
              style={{ padding: '12px 14px', borderRadius: 8, border: '1px solid var(--vf-line)' }}
            >
              <option value="">{t('lead.pickVersion')}</option>
              {variants.map((v) => (
                <option key={v.id} value={v.id}>{v.name}</option>
              ))}
            </select>
          </label>
          <Input label={t('lead.name')} value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
          <Input label={t('lead.phone')} value={phone} onChange={(e) => setPhone(e.target.value)} required autoComplete="tel" />
          <Input label={t('lead.wantDate')} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          {error && <p role="alert" style={{ color: '#b42318', margin: 0 }}>{error}</p>}
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? t('lead.booking') : t('lead.confirmBook')}
          </Button>
        </form>
      )}
    </Modal>
  );
}
