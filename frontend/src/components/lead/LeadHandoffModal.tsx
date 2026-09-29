/**
 * Reusable lead handoff modal — exact LeadCreate contract:
 * name, phone, session_id, interested_vehicle_ids.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createLead } from '../../api/leadApi';
import { ensureSessionExists } from '../../api/sessionApi';
import { useAppStore } from '../../store/useAppStore';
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
  const sessionId = useAppStore((s) => s.sessionId);
  const setSessionId = useAppStore((s) => s.setSessionId);
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<LeadResponse | null>(null);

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
    if (!vehicleId) {
      setError('Chưa xác định dòng xe quan tâm.');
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
      });
      setDone(lead);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal isOpen={open} onClose={close} title="Liên hệ tư vấn viên" subtitle="Tư vấn viên VinFast sẽ gọi lại trong 24 giờ">
      {done ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p>✅ Yêu cầu đã được ghi nhận!</p>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>Mã yêu cầu: <strong>{done.lead_id}</strong></li>
            <li>Trạng thái: <strong>{done.status}</strong></li>
            <li>Xe quan tâm: <strong>{done.interested_vehicle_ids.join(', ')}</strong></li>
          </ul>
          <Button
            variant="primary"
            onClick={() => navigate('/my-leads', { state: { lead: done } })}
          >
            Xem yêu cầu của tôi
          </Button>
        </div>
      ) : (
        <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Input label="Họ tên" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
          <Input
            label="Số điện thoại"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
            autoComplete="tel"
            placeholder="09xxxxxxxx"
          />
          {error && <p role="alert" style={{ color: '#b42318', margin: 0 }}>{error}</p>}
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? 'Đang gửi…' : 'Gửi yêu cầu'}
          </Button>
        </form>
      )}
    </Modal>
  );
}
