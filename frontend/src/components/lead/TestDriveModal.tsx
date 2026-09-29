/**
 * Reusable test-drive booking modal — exact TestDriveCreate contract.
 * Creates (or reuses, via backend idempotency) the linked lead.
 */
import { useEffect, useState } from 'react';
import { createTestDrive } from '../../api/leadApi';
import { ensureSessionExists } from '../../api/sessionApi';
import { listVehicles } from '../../api/catalogApi';
import { useAppStore } from '../../store/useAppStore';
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
  const sessionId = useAppStore((s) => s.sessionId);
  const setSessionId = useAppStore((s) => s.setSessionId);
  const [variants, setVariants] = useState<Array<{ id: string; name: string }>>([]);
  const [variantId, setVariantId] = useState(defaultVariantId ?? '');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<TestDriveResponse | null>(null);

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
      });
      setDone(res);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal isOpen={open} onClose={close} title="Đặt lịch lái thử" subtitle="Trải nghiệm thực tế cùng tư vấn viên">
      {done ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p>✅ Đặt lịch thành công!</p>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>Mã đặt lịch: <strong>{done.id}</strong></li>
            <li>Phiên bản: <strong>{done.variant_id}</strong></li>
            <li>Ngày hẹn: <strong>{done.requested_date}</strong></li>
          </ul>
          <Button variant="primary" onClick={close}>Hoàn tất</Button>
        </div>
      ) : (
        <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 600 }}>
            Phiên bản
            <select
              value={variantId}
              onChange={(e) => setVariantId(e.target.value)}
              required
              style={{ padding: '12px 14px', borderRadius: 8, border: '1px solid var(--vf-line)' }}
            >
              <option value="">— Chọn phiên bản —</option>
              {variants.map((v) => (
                <option key={v.id} value={v.id}>{v.name}</option>
              ))}
            </select>
          </label>
          <Input label="Họ tên" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
          <Input label="Số điện thoại" value={phone} onChange={(e) => setPhone(e.target.value)} required autoComplete="tel" />
          <Input label="Ngày mong muốn" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          {error && <p role="alert" style={{ color: '#b42318', margin: 0 }}>{error}</p>}
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? 'Đang đặt…' : 'Xác nhận đặt lịch'}
          </Button>
        </form>
      )}
    </Modal>
  );
}
